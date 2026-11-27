"""Exercise the completed workflows against the native local app, without API mocks."""
import json, uuid, urllib.request, urllib.error
from pathlib import Path
from datetime import datetime, timedelta, timezone

ROOT = Path(__file__).resolve().parents[3]
CREDS = json.loads((ROOT / '.runtime/credentials.json').read_text(encoding='utf-8'))
RESULTS = []

def api(method, path, body=None, token=None, expect=200):
    headers = {'Content-Type': 'application/json', 'X-Requested-With': 'MotoShop'}
    if token:
        headers['Authorization'] = 'Bearer ' + token
    req = urllib.request.Request('http://127.0.0.1:8080/api' + path,
        None if body is None else json.dumps(body).encode(), headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=25) as response:
            status, raw = response.status, response.read()
    except urllib.error.HTTPError as error:
        status, raw = error.code, error.read()
    assert status == expect, f'{method} {path}: expected {expect}, got {status}: {raw[:200].decode(errors="replace")}'
    return json.loads(raw) if raw else None

def passed(name):
    RESULTS.append(name)
    print('PASS', name, flush=True)

admin_login = api('POST', '/auth/login', {'username': CREDS['sellerUsername'], 'password': CREDS['sellerPassword']})
assert admin_login['user']['role'] == 'ROLE_ADMIN'
admin = admin_login['accessToken']
customer = api('POST', '/auth/login', {'username': CREDS['customerUsername'], 'password': CREDS['customerPassword']})['accessToken']
api('GET', '/admin/references/brands', expect=401)
api('GET', '/admin/references/brands', token=customer, expect=403)
api('GET', '/cart', token=admin, expect=403)
passed('Guest / customer / admin access boundaries')

suffix = uuid.uuid4().hex[:10]
for kind in ['brands', 'categories']:
    r = api('POST', '/admin/references/' + kind, {'name': 'LOCALTEST ' + suffix, 'slug': 'localtest-' + suffix}, admin)
    api('PUT', f'/admin/references/{kind}/{r["id"]}', {'name': 'LOCALTEST updated ' + suffix, 'slug': 'updated-' + suffix}, admin)
    api('DELETE', f'/admin/references/{kind}/{r["id"]}', token=admin)
passed('Brand and category create / edit / delete')

username = 'completion_' + suffix
email = username + '@example.test'
api('POST', '/auth/register', {'username': username, 'email': email, 'password': 'LocalTest123!', 'fullName': 'LOCALTEST workflow account'}, expect=201)
new_session = api('POST', '/auth/login', {'username': username, 'password': 'LocalTest123!'})
other = new_session['accessToken']
api('POST', '/me/password', {'oldPassword': 'wrong', 'newPassword': 'ChangedLocal123!'}, other, expect=409)
api('POST', '/me/password', {'oldPassword': 'LocalTest123!', 'newPassword': 'ChangedLocal123!'}, other)
api('GET', '/me', token=other, expect=401)
api('POST', '/auth/login', {'username': username, 'password': 'LocalTest123!'}, expect=401)
other = api('POST', '/auth/login', {'username': username, 'password': 'ChangedLocal123!'})['accessToken']
passed('Password change rejects wrong password and invalidates old access')

known = api('POST', '/auth/password/request', {'email': email})
unknown = api('POST', '/auth/password/request', {'email': 'nonexistent-' + suffix + '@example.test'})
assert known == unknown
pending = next(r for r in api('GET', '/admin/password-resets', token=admin) if r['username'] == username)
api('POST', f'/admin/password-resets/{pending["id"]}/issue', {'note': 'LOCALTEST verified identity'}, other, expect=403)
link = api('POST', f'/admin/password-resets/{pending["id"]}/issue', {'note': 'LOCALTEST: simulated in-person account verification'}, admin)['path']
reset_token = link.split('token=', 1)[1]
api('POST', '/auth/password/reset', {'token': reset_token, 'password': 'RecoveredLocal123!'})
api('POST', '/auth/password/reset', {'token': reset_token, 'password': 'OtherLocal123!'}, expect=409)
api('GET', '/me', token=other, expect=401)
other = api('POST', '/auth/login', {'username': username, 'password': 'RecoveredLocal123!'})['accessToken']
passed('Admin-assisted reset is private, verified and single use')

product = next(p for p in api('GET', '/products?type=ACCESSORY&size=100')['content'] if p['stockQuantity'] > 2)
variant = next(v for v in api('GET', f'/products/{product["id"]}/variants') if v['stockQuantity'] > 2)
body = {'items': [{'productId': product['id'], 'variantId': variant['id'], 'quantity': 1}]}
api('POST', '/me/chat-orders', body, expect=401)
api('POST', '/me/chat-orders', body, admin, expect=403)
draft = api('POST', '/me/chat-orders', body, customer)
confirm = {'accepted': True, 'highValueAcknowledged': True, 'checkout': {
    'requestId': draft['id'], 'orderType': 'RETAIL', 'paymentMethod': 'COD',
    'customerName': 'LOCALTEST chat customer', 'phone': '0900000000',
    'address': 'LOCALTEST address', 'fulfillmentMethod': 'DELIVERY', 'note': 'LOCALTEST completion smoke'}}
api('POST', f'/me/chat-orders/{draft["id"]}/confirm', confirm, other, expect=404)
not_accepted = {**confirm, 'accepted': False}
api('POST', f'/me/chat-orders/{draft["id"]}/confirm', not_accepted, customer, expect=400)
order = api('POST', f'/me/chat-orders/{draft["id"]}/confirm', confirm, customer)
assert api('POST', f'/me/chat-orders/{draft["id"]}/confirm', confirm, customer)['id'] == order['id']
api('GET', f'/orders/{order["id"]}/history', token=other, expect=404)
assert api('GET', f'/orders/{order["id"]}/history', token=customer)
api('POST', f'/orders/{order["id"]}/cancel', token=customer)
passed('Chat quote ownership / explicit confirmation / duplicate prevention / order history')

bike = next(p for p in api('GET', '/products?type=MOTORBIKE&size=100')['content'] if p['stockQuantity'] > 0)
bv = next(v for v in api('GET', f'/products/{bike["id"]}/variants') if v['stockQuantity'] > 0)
bd = api('POST', '/me/chat-orders', {'items': [{'productId': bike['id'], 'variantId': bv['id'], 'quantity': 1}]}, customer)
assert bd['quote']['highValue']
confirm['checkout']['requestId'] = bd['id']
api('POST', f'/me/chat-orders/{bd["id"]}/confirm', confirm, customer, expect=409)
confirm['checkout'].update(fulfillmentMethod='PICKUP', pickupAt=(datetime.now(timezone.utc)+timedelta(days=1)).isoformat(), address='Nhận tại cửa hàng')
bo = api('POST', f'/me/chat-orders/{bd["id"]}/confirm', confirm, customer)
assert bo['status'] == 'NEW' and bo['fulfillmentMethod'] == 'PICKUP'
api('POST', f'/orders/{bo["id"]}/cancel', token=customer)
passed('Motorbike chat ordering requires store pickup and remains pending admin confirmation')

completed = next(o for o in api('GET', '/orders?size=100', token=customer)['content'] if o['status'] == 'DONE')
line = next(i for i in api('GET', '/orders/' + str(completed['id']), token=customer)['items'] if not i['gift'])
existing = next((r for r in api('GET', '/me/reviews', token=customer) if r['productId'] == line['productId']), None)
if existing:
    assert existing['content'].startswith('LOCALTEST'), 'Existing customer content preserved; use a fresh fixture'
    review_id = existing['id']
else:
    review_id = api('POST', f'/products/{line["productId"]}/reviews', {'rating': 5, 'content': 'LOCALTEST verified purchase review', 'images': []}, customer, expect=201)['id']
api('PUT', '/me/reviews/' + review_id, {'rating': 4, 'content': 'LOCALTEST edited review', 'images': []}, customer)
api('DELETE', '/me/reviews/' + review_id, token=other, expect=404)
api('PATCH', '/admin/reviews/' + review_id, {'hidden': True, 'reason': 'LOCALTEST moderation'}, admin)
assert all(r['id'] != review_id for r in api('GET', f'/products/{line["productId"]}/reviews')['content'])
api('PATCH', '/admin/reviews/' + review_id, {'hidden': False, 'reason': 'LOCALTEST restore'}, admin)
api('DELETE', '/me/reviews/' + review_id, token=customer)
passed('Verified review edit / ownership / moderation / restore / delete')

(ROOT/'data/catalog/completion-smoke-results.json').write_text(json.dumps({'passed': True, 'mockedApis': False, 'scenarios': RESULTS, 'ordersAreTestTransactions': True}, ensure_ascii=False, indent=2), encoding='utf-8')
print('All completion API scenarios passed.', flush=True)
