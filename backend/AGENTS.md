# Backend package convention

Root package: `vn.motoshop`. New files follow the layer structure used by eshop:

- `entity`: JPA entities and persistence enums.
- `repository`: JPA repositories; never nest Mongo repositories here.
- `document`: MongoDB documents.
- `mongo`: Spring Data MongoDB repositories.
- `service`, `dto`, `exception`, `security`, `config`: corresponding application layers.
- `api`, `api/admin`: REST controllers; do not introduce `controller` packages.
- `cart`: only cart-specific classes when needed.
- `tracking`, `recommendation`, `ai`: isolated extensions; their implementation helpers may remain within these namespaces. REST entry points belong to `api` or `api/admin`.

Keep JPA repository scanning at `vn.motoshop.repository` and Mongo repository scanning at `vn.motoshop.mongo`. The packages must not overlap.

Package refactors must update production and test references, including static/wildcard imports and configuration strings. Do not change business behavior as part of a package-only refactor. Report actual executed test counts and skipped tests separately.
