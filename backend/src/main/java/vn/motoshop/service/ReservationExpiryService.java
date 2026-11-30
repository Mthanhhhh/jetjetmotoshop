package vn.motoshop.service;

import jakarta.persistence.*;
import java.time.Instant;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import vn.motoshop.entity.*;

@Service
public class ReservationExpiryService {
  private final EntityManager db;
  private final StoreBusinessService store;
  private final NotificationService notifications;

  public ReservationExpiryService(
      EntityManager db, StoreBusinessService store, NotificationService notifications) {
    this.db = db;
    this.store = store;
    this.notifications = notifications;
  }

  @Scheduled(fixedDelayString = "${app.orders.expiry-poll-ms:60000}")
  @Transactional
  public void expire() {
    var rows =
        db.createNativeQuery(
                "select * from orders where status='NEW'and reserved_until<=now()and not"
                    + " exists(select 1 from payment p where p.order_id=orders.id) order by id"
                    + " limit 25 for update skip locked",
                Order.class)
            .getResultList();
    for (Object value : rows) {
      var o = (Order) value;
      var items =
          db.createQuery(
                  "select i from OrderItem i where i.order=:o order by i.product.id,i.id",
                  OrderItem.class)
              .setParameter("o", o)
              .getResultList();
      for (var item : items) store.restoreLine(item, item.getQuantity(), "RESERVATION_EXPIRED");
      db.createQuery(
              "update VehicleUnit u set u.orderItem=null,u.status='AVAILABLE'where"
                  + " u.orderItem.order=:o")
          .setParameter("o", o)
          .executeUpdate();
      db.createQuery(
              "update VehicleAssignment a set a.cancelledAt=:now where a.orderItem.order=:o and"
                  + " a.returnedAt is null and a.cancelledAt is null")
          .setParameter("now", Instant.now())
          .setParameter("o", o)
          .executeUpdate();
      o.setStatus("CANCELLED");
      var history = new OrderStatusHistory();
      history.setOrder(o);
      history.setPreviousStatus("NEW");
      history.setStatus("CANCELLED");
      history.setReason("SYSTEM:RESERVATION_EXPIRED");
      history.setChangedAt(Instant.now());
      db.persist(history);
      notifications.send(
          o.getUser(),
          "Đơn #" + o.getId() + " hết hạn giữ hàng",
          "Đơn chưa được xác nhận và chưa thu tiền đã được hủy; hàng được trả lại kho.",
          "/don-hang/" + o.getId());
    }
  }
}
