# KisanMart Phase 22.1.3 — Provisional Conceptual ERD

## 1. Document status and scope

**Status:** Provisional conceptual design only.
**Approval status:** Not approved for logical or physical database design, implementation or public launch.

The architecture directions in the supporting documents are conditionally accepted, but that acceptance does not imply implementation approval or that this conceptual ERD is ready for schema design. The provisional ERD remains subject to formal approval of the affected ADRs and public-launch gates.

This document describes the currently supported conceptual entities and relationships for the six core domains:

1. Identity and memberships
2. Seller and store
3. Product catalogue, variants and listings
4. Inventory and reservations
5. Customer and orders
6. Immutable commercial snapshots

Payments, refunds, ledger, settlements, returns, delivery, support management, notifications and audit are intentionally limited to future-module boundary references. They are not fully modeled here.

This ERD does not define SQL, physical columns, database types, migrations or actual PostgreSQL tables. It must not be interpreted as approval of a pending ADR.

## 2. Architecture assumptions

The following assumptions are preserved from the approved architecture direction:

- KisanMart remains a React/Vite application with a planned NestJS modular monolith.
- PostgreSQL/PostGIS is the proposed system of record for transactional and geospatial data.
- Identity, roles and memberships are separate concepts.
- Authorization uses RBAC plus resource scope and object-level checks.
- A seller is a commercial organization. A store is a separate operating location or business unit.
- Global products are platform-governed. Seller listings are store and seller offers.
- Inventory is associated with a listing, variant representation, store and stock location.
- A parent customer order may contain multiple seller suborders.
- Immutable commercial values are captured at the point an order or suborder is created.
- Provider operations are external to PostgreSQL transactions and must be reconciled by durable workflows.
- The conceptual model may change when the listed ADRs are approved.

Unless a relationship is explicitly marked `PROVISIONAL — ADR APPROVAL REQUIRED`, the relationship is an architecture-preserved direction that still requires final logical-schema review.

Architecture acceptance of these directions is conditional and does not constitute approval to implement the model, create a database schema or migrate data. Implementation approval remains separately gated on the affected ADR decisions and the public-launch approval process.

## 3. Conceptual ERD overview

```mermaid
erDiagram
    USER ||--o{ SELLER_MEMBERSHIP : holds
    USER ||--o{ STORE_MEMBERSHIP : holds
    SELLER ||--o{ SELLER_MEMBERSHIP : has
    SELLER ||--o{ STORE : operates
    STORE ||--o{ STORE_MEMBERSHIP : assigns
    STORE ||--o{ STORE_LOCATION : has

    GLOBAL_PRODUCT ||--o{ PRODUCT_VARIANT : has
    CATEGORY ||--o{ GLOBAL_PRODUCT_CATEGORY : classifies
    GLOBAL_PRODUCT ||--o{ GLOBAL_PRODUCT_CATEGORY : belongs_to
    GLOBAL_PRODUCT ||--o{ SELLER_LISTING : represented_by
    PRODUCT_VARIANT o|--o{ SELLER_LISTING : may_be_offered_as
    STORE ||--o{ SELLER_LISTING : publishes

    STORE ||--o{ STOCK_LOCATION : contains
    SELLER_LISTING ||--o{ INVENTORY_ITEM : supplies
    PRODUCT_VARIANT o|--o{ INVENTORY_ITEM : identifies
    STOCK_LOCATION ||--o{ INVENTORY_ITEM : holds
    INVENTORY_ITEM ||--o{ INVENTORY_RESERVATION : has
    INVENTORY_ITEM ||--o{ INVENTORY_MOVEMENT : records

    USER o|--o| CUSTOMER : represents_provisional
    CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
    CUSTOMER ||--o{ CUSTOMER_ORDER : places
    CUSTOMER_ORDER ||--|{ SELLER_SUBORDER : contains
    STORE ||--o{ SELLER_SUBORDER : fulfills
    SELLER_SUBORDER ||--|{ ORDER_LINE : contains
    SELLER_LISTING ||--o{ ORDER_LINE : is_priced_by

    ORDER_LINE ||--|{ ORDER_LINE_SNAPSHOT : captures_initial_and_revisions
    SELLER_SUBORDER ||--|{ SELLER_STORE_SNAPSHOT : captures_initial_and_revisions
    CUSTOMER_ORDER ||--|{ DELIVERY_ADDRESS_SNAPSHOT : captures_initial_and_revisions
    CUSTOMER_ADDRESS o|--o{ DELIVERY_ADDRESS_SNAPSHOT : may_supply

    ACTOR_SCOPE {
        string actor_scope_id
        string actor_type
        string actor_identity
        string workflow_scope
    }
    IDEMPOTENCY_KEY {
        string idempotency_key_id
        string resulting_resource_type
        string resulting_resource_id
    }
    ACTOR_SCOPE ||--o{ IDEMPOTENCY_KEY : provides_scope
```

Future payments, refunds, ledger, settlements, returns, delivery, support management, notifications and audit modules are dependencies, not entities in this core ERD. They are described in Section 14 and must not be interpreted as approved database tables.

`ACTOR_SCOPE` is a cross-cutting conceptual entity, not a value object. It identifies the authority-bearing context for an operation: a human authenticated `USER`, a service or provider operation, or a system workflow. A human actor scope may reference a `USER`; service, provider and workflow actor scopes remain valid without a human `USER` identity. It is modeled as an entity because its scope identity must be stable and attributable across workflows and idempotency records.

## 4. Identity and membership ERD

```mermaid
erDiagram
    USER {
        string identity_id
        string account_status
    }
    PLATFORM_ROLE {
        string role_id
        string role_name
    }
    PLATFORM_ROLE_GRANT {
        string grant_id
        string status
        timestamp effective_at
        timestamp expires_at
    }
    PERMISSION {
        string permission_id
        string stable_permission_name
    }
    ROLE_PERMISSION {
        string role_permission_id
        string role_id
        string permission_id
        string assignment_status
        timestamp effective_at
        timestamp expires_at
    }
    SESSION {
        string session_id
        string session_status
        timestamp expires_at
        string authentication_strength
    }
    APPROVAL_EVIDENCE {
        string approval_evidence_id
        string actor_user_id
        string approver_user_id
        string subject_resource_type
        string subject_resource_id
        timestamp approval_at
        string approval_status
    }
    SELLER_MEMBERSHIP {
        string seller_membership_id
        string seller_membership_role
        string membership_status
        timestamp effective_at
        timestamp expires_at
    }
    STORE_MEMBERSHIP {
        string store_membership_id
        string store_membership_role
        string membership_status
        timestamp effective_at
        timestamp expires_at
    }
    CUSTOMER {
        string customer_id
        string customer_status
    }
    ACTOR_SCOPE {
        string actor_scope_id
        string actor_type
        string actor_identity
        string workflow_scope
    }
    CUSTOMER_PROFILE {
        string customer_profile_id
        string status
    }

    USER ||--o{ SESSION : has
    USER ||--o{ PLATFORM_ROLE_GRANT : receives
    PLATFORM_ROLE ||--o{ PLATFORM_ROLE_GRANT : is_assigned_by
    PLATFORM_ROLE ||--o{ ROLE_PERMISSION : has_assignment
    PERMISSION ||--o{ ROLE_PERMISSION : has_assignment
    USER o|--o| CUSTOMER : represents_provisional
    CUSTOMER o|--o| CUSTOMER_PROFILE : may_have_provisional
    USER ||--o{ SELLER_MEMBERSHIP : holds
    USER ||--o{ STORE_MEMBERSHIP : holds
    USER o|--o{ ACTOR_SCOPE : may_initiate
    USER ||--o{ APPROVAL_EVIDENCE : acts_as_actor
    USER o|--o{ APPROVAL_EVIDENCE : acts_as_approver
```

The exact role-to-permission and grant cardinality is an authorization implementation concern, but the concepts are required.

### Identity relationship rules

- A `USER` may hold zero or more platform role grants.
- A `USER` may hold zero or more seller memberships.
- A `USER` may hold zero or more store memberships.
- The customer persona is separate from the platform identity.
- `USER-CUSTOMER` remains a provisional one-to-one model. A separate identity/persona decision is required before it is treated as a final business key.
- A `USER` does not receive store authority merely by holding a seller membership.
- A `USER` does not receive seller-owner authority merely by holding a store membership.
- Membership expiration and revocation must be represented by status and time.
- Revoked memberships remain available as historical records.
- `ACTOR_SCOPE` is a cross-cutting entity that represents the contextual authority and identity of an operation. Human operations may originate from a `USER`; service, provider and system-workflow operations have actor scopes without requiring a human identity.

`USER-CUSTOMER` is modeled as optional-one-to-optional-one in this provisional view. It must not imply that every user is a customer or that multi-persona support is approved.

`ROLE_PERMISSION` is the associative entity for platform-role-to-permission assignments. A `PLATFORM_ROLE` may have zero or many `ROLE_PERMISSION` assignments, and a `PERMISSION` may have zero or many `ROLE_PERMISSION` assignments. Seller and store membership roles are separate membership-role scopes and may require their own grant/permission mapping in the approved authorization model; this ERD does not silently combine those role scopes with platform roles.

Every `ROLE_PERMISSION` belongs to exactly one `PLATFORM_ROLE` and exactly one `PERMISSION`. The assignment may have effective and expiry state, but its scope and policy constraints remain subject to authorization decisions rather than these entity relationships alone.

`APPROVAL_EVIDENCE` distinguishes the acting user, independently approving user and subject resource. It must not be represented solely by a generic user relationship.

`CUSTOMER_PROFILE` is not assumed to be mandatory for every customer. The relationship remains provisional: a customer may have zero or one profile, and any profile should belong to the applicable customer. The source architecture does not establish a mandatory one-to-one business requirement.

Support cases and support teams are outside this core identity ERD and are described only as future Support Management module concepts in Section 14.

## 5. Seller and store ERD

```mermaid
erDiagram
    USER {
        string identity_id
    }
    SELLER {
        string seller_id
        string seller_status
    }
    SELLER_MEMBERSHIP {
        string seller_membership_id
        string membership_role
        string membership_status
    }
    STORE {
        string store_id
        string store_status
    }
    STORE_MEMBERSHIP {
        string store_membership_id
        string membership_role
        string membership_status
    }
    STORE_LOCATION {
        string store_location_id
        string location_status
    }

    USER ||--o{ SELLER_MEMBERSHIP : holds
    SELLER ||--o{ SELLER_MEMBERSHIP : grants
    USER ||--o{ STORE_MEMBERSHIP : holds
    STORE ||--o{ STORE_MEMBERSHIP : grants
    SELLER ||--o{ STORE : operates
    STORE ||--o{ STORE_LOCATION : has
```

### Seller/store cardinality and optionality

- One `SELLER` may operate many `STORE` records.
- One `STORE` belongs to exactly one seller in the conceptual direction, unless ADR-014 approves a different seller/store governance model.
- One `USER` may hold many seller memberships.
- One `SELLER` may have many seller memberships.
- One `USER` may hold many store memberships.
- One `STORE` may have many store memberships.
- `STORE_LOCATION` is optional and provisional until ADR-004 determines whether store location is a separate entity or a geographic property.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Final seller/store authority, onboarding and StoreLocation ownership depend on ADR-014 and ADR-004.

## 6. Product catalogue and listing ERD

```mermaid
erDiagram
    GLOBAL_PRODUCT {
        string global_product_id
        string canonical_status
    }
    CATEGORY {
        string category_id
        string category_status
    }
    GLOBAL_PRODUCT_CATEGORY {
        string global_product_category_id
    }
    PRODUCT_VARIANT {
        string product_variant_id
        string variant_status
    }
    VARIANT_ATTRIBUTE {
        string variant_attribute_id
    }
    SELLER_LISTING {
        string seller_listing_id
        string listing_status
    }
    LISTING_MODERATION_RECORD {
        string moderation_record_id
        string moderation_status
    }
    STORE {
        string store_id
    }

    GLOBAL_PRODUCT ||--o{ PRODUCT_VARIANT : has
    PRODUCT_VARIANT ||--o{ VARIANT_ATTRIBUTE : has
    CATEGORY ||--o{ GLOBAL_PRODUCT_CATEGORY : classifies
    GLOBAL_PRODUCT ||--o{ GLOBAL_PRODUCT_CATEGORY : belongs_to
    GLOBAL_PRODUCT ||--o{ SELLER_LISTING : is_represented_by
    PRODUCT_VARIANT o|--o{ SELLER_LISTING : may_be_offered_as
    STORE ||--o{ SELLER_LISTING : publishes
    SELLER_LISTING ||--o{ LISTING_MODERATION_RECORD : has
```

### Catalogue cardinality and optionality

- One `GLOBAL_PRODUCT` may have many `PRODUCT_VARIANT` records.
- A listing is tied to exactly one global product.
- A listing may reference exactly one approved variant representation or the approved no-variant representation.
- One store may publish many listings.
- One listing belongs to exactly one store in this conceptual direction.
- Category-to-product cardinality is provisional pending the approved taxonomy model.
- Listing moderation history must not alter a previously captured order snapshot.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Canonical identifiers and global-product ownership depend on ADR-001.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Variant-required versus optional-base-listing semantics and listing/variant mapping depend on ADR-015.

## 7. Inventory ERD

```mermaid
erDiagram
    STORE {
        string store_id
    }
    STOCK_LOCATION {
        string stock_location_id
        string location_status
    }
    SELLER_LISTING {
        string seller_listing_id
        string listing_status
    }
    PRODUCT_VARIANT {
        string product_variant_id
        string variant_status
    }
    INVENTORY_ITEM {
        string inventory_item_id
        string listing_id
        string variant_id
        string stock_location_id
    }
    INVENTORY_RESERVATION {
        string inventory_reservation_id
        string reservation_status
        timestamp expires_at
    }
    INVENTORY_RESERVATION_HISTORY {
        string reservation_history_id
        string reservation_event
        timestamp occurred_at
    }
    INVENTORY_MOVEMENT {
        string inventory_movement_id
        string movement_type
        decimal quantity_delta
        timestamp occurred_at
    }
    INVENTORY_BALANCE {
        string inventory_balance_id
        string inventory_item_id
        string balance_status
    }

    STORE ||--o{ STOCK_LOCATION : contains
    SELLER_LISTING ||--o{ INVENTORY_ITEM : supplies
    PRODUCT_VARIANT o|--o{ INVENTORY_ITEM : identifies
    STOCK_LOCATION ||--o{ INVENTORY_ITEM : holds
    INVENTORY_ITEM ||--o{ INVENTORY_RESERVATION : has
    INVENTORY_RESERVATION ||--o{ INVENTORY_RESERVATION_HISTORY : produces
    INVENTORY_ITEM ||--o{ INVENTORY_MOVEMENT : records
    INVENTORY_ITEM ||--o| INVENTORY_BALANCE : may_have
```

### Inventory consistency

For every inventory item:

- `inventory item listing` must belong to the same global product represented by the variant
- `inventory item variant` must agree with the seller listing variant, or both must use the approved no-variant representation
- The inventory store scope is derived through `SELLER_LISTING.store_id` and `STOCK_LOCATION.store_id`; no separate stored store identity is assumed on `INVENTORY_ITEM`

The store consistency rule is that the store owning the listing and the store owning the stock location must agree. Consistency is enforced by domain workflows and, if approved by the physical design, database constraints that compare or derive both scopes; it must not be maintained through a redundant store identifier that can diverge. A separate stored store identity may be introduced only if a later ADR explicitly approves the need and defines a synchronization and validation mechanism.

`INVENTORY_BALANCE` is conditional. It should exist only if ADR-017 approves a separately stored balance snapshot instead of deriving/reconciling balance solely from movements and the approved reservation model.

Every existing `INVENTORY_BALANCE` belongs to exactly one `INVENTORY_ITEM`. An `INVENTORY_ITEM` may have zero or one `INVENTORY_BALANCE`.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Availability, reservation and stock-decrement semantics depend on ADR-002.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Whether balances are derived or separately stored, and how corrections are represented, depends on ADR-017.

## 8. Customer and order ERD

```mermaid
erDiagram
    USER {
        string identity_id
    }
    CUSTOMER {
        string customer_id
        string customer_status
    }
    CUSTOMER_PROFILE {
        string customer_profile_id
    }
    CUSTOMER_ADDRESS {
        string customer_address_id
        string address_status
    }
    CUSTOMER_ORDER {
        string customer_order_id
        string order_status
        string currency
    }
    SELLER_SUBORDER {
        string seller_suborder_id
        string suborder_status
    }
    STORE {
        string store_id
    }
    ORDER_LINE {
        string order_line_id
        decimal quantity
    }
    SELLER_LISTING {
        string seller_listing_id
    }
    IDEMPOTENCY_KEY {
        string idempotency_key_id
        string actor_scope_id
        string operation_name
        string operation_scope
        string key_identity
        string operation_status
        string resulting_resource_type
        string resulting_resource_id
    }
    ACTOR_SCOPE {
        string actor_scope_id
        string actor_type
        string actor_identity
        string workflow_scope
    }

    USER o|--o| CUSTOMER : represents_provisional
    CUSTOMER o|--o| CUSTOMER_PROFILE : may_have_provisional
    CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
    CUSTOMER ||--o{ CUSTOMER_ORDER : places
    CUSTOMER_ORDER ||--|{ SELLER_SUBORDER : contains
    STORE ||--o{ SELLER_SUBORDER : fulfills
    SELLER_SUBORDER ||--|{ ORDER_LINE : contains
    SELLER_LISTING ||--o{ ORDER_LINE : is_priced_as
    ACTOR_SCOPE ||--o{ IDEMPOTENCY_KEY : provides_scope
```

### Customer/order cardinality and optionality

- One `USER` may correspond to one customer persona in the most direct model.
- One `CUSTOMER` may have many addresses.
- One `CUSTOMER` may place many parent orders.
- One `CUSTOMER_ORDER` may contain one or many seller suborders.
- One `SELLER_SUBORDER` belongs to exactly one store.
- One `SELLER_SUBORDER` contains one or more order lines.
- One `SELLER_LISTING` may appear on zero or many order lines.
- One `ORDER_LINE` belongs to exactly one suborder.
- `IDEMPOTENCY_KEY` is scoped by actor scope and operation scope. Actor scope may represent an authenticated user, service, provider operation or system workflow. It must not assume every key is initiated by a human `USER`; the concept also includes machine and service actors.
- The uniqueness boundary is the combination of the actor scope, operation identity/scope and key identity, not a globally reusable key string.
- A key may be initially created without a resulting resource and later reference the resource produced by a replayed operation.
- The resulting resource is typed. It may reference an order, reservation or another supported resource. No direct `CUSTOMER_ORDER` relationship is assumed for every idempotency key.
- `resulting_resource_type` and `resulting_resource_id` are a conceptual typed reference, not an automatically enforced conventional single foreign key. The resource type identifies the supported resource model, and the resource identity identifies the occurrence within that model.
- The eventual logical or physical design must define and enforce resource existence, resource ownership and scope, correct replay behavior, deletion/retention/tombstone behavior and prevention of references to unrelated or unauthorized resources.
- This typed-reference integrity is unresolved and must not prematurely select one database implementation; approved domain workflows and authorization checks remain mandatory even where direct referential constraints are possible.
- Provider, inventory, reservation and refund workflows may use keys for different resulting resource types.
- Final physical implementation and referential-integrity decisions remain unresolved.

**PROVISIONAL — ADR APPROVAL REQUIRED:** State ownership and parent/suborder/line transitions depend on ADR-003.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Whether one order line may have multiple snapshot revisions depends on ADR-016.

## 9. Immutable snapshot ERD

```mermaid
erDiagram
    CUSTOMER_ORDER {
        string customer_order_id
    }
    CUSTOMER_ADDRESS {
        string customer_address_id
    }
    SELLER_SUBORDER {
        string seller_suborder_id
    }
    ORDER_LINE {
        string order_line_id
    }
    ORDER_LINE_SNAPSHOT {
        string order_line_snapshot_id
        string order_line_id
        string revision_id
        string previous_revision_id
        string captured_listing_identity
        string captured_variant_identity
        string captured_commercial_values
        timestamp captured_at
    }
    SELLER_STORE_SNAPSHOT {
        string seller_store_snapshot_id
        string suborder_id
        string revision_id
        string previous_revision_id
        string captured_seller_identity
        string captured_store_identity
        timestamp captured_at
    }
    DELIVERY_ADDRESS_SNAPSHOT {
        string delivery_address_snapshot_id
        string parent_order_id
        string customer_address_id
        string revision_id
        string previous_revision_id
        string captured_address_values
        timestamp captured_at
    }
    TAX_SNAPSHOT {
        string tax_snapshot_id
        string order_line_snapshot_id
    }
    DISCOUNT_SNAPSHOT {
        string discount_snapshot_id
        string order_line_snapshot_id
    }

    ORDER_LINE ||--|{ ORDER_LINE_SNAPSHOT : captures_initial_and_revisions
    ORDER_LINE_SNAPSHOT ||--o{ TAX_SNAPSHOT : owns_tax_component
    ORDER_LINE_SNAPSHOT ||--o{ DISCOUNT_SNAPSHOT : owns_discount_component
    SELLER_SUBORDER ||--|{ SELLER_STORE_SNAPSHOT : captures_initial_and_revisions
    CUSTOMER_ORDER ||--|{ DELIVERY_ADDRESS_SNAPSHOT : captures_initial_and_revisions
    CUSTOMER_ADDRESS o|--o{ DELIVERY_ADDRESS_SNAPSHOT : source_identity
```

### Snapshot cardinality and optionality

- An order line must have at least one initial immutable snapshot. A correction or approved recreation creates a new append-only revision linked to the prior revision; it does not update the initial row.
- Captured snapshot payload fields are immutable once captured. Mutable snapshot status fields are not part of this conceptual model; lifecycle and event outcomes should be represented by separate immutable events or workflow records if approved.
- The initial and subsequent revisions are therefore parented by the order line. Revision relationships remain provisional under ADR-016 until the full versioning and integrity mechanism is approved.
- If retained as children, each `TAX_SNAPSHOT` belongs to exactly one `ORDER_LINE_SNAPSHOT`, and each `DISCOUNT_SNAPSHOT` belongs to exactly one `ORDER_LINE_SNAPSHOT`. One `ORDER_LINE_SNAPSHOT` may have zero or many tax components and zero or many discount components.
- Tax and discount snapshot ownership remains provisional pending ADR-016 and relevant tax/financial decisions. This ERD does not define tax rules or additional commercial accounting entities.
- Revision predecessor integrity requires a non-cyclic, one-predecessor link. Duplicate revisions are prevented by a unique revision identity within the snapshot scope and a unique initial/revision transition rule when approved physically.
- Branching revisions must be rejected or represented only through an explicitly approved separate correction event. The normal correction path is append-only and linked to the original or prior revision.
- A suborder captures seller/store context through at least one initial immutable snapshot. Subsequent revisions are append-only and require revision/actor/reason relationships.
- A parent order, rather than every seller suborder by default, captures the delivery address. Delivery address snapshot ownership on a suborder or line remains unresolved and must not be assumed.
- The live customer address may supply an initial delivery snapshot, but later address changes must not alter the captured address.
- Live seller, store, listing, variant and address records are source references only. They must not rewrite historical snapshots.

**PROVISIONAL — ADR APPROVAL REQUIRED:** Snapshot scope, integrity mechanism, versioning and retention depend on ADR-016.

## 10. Cross-domain relationship explanation

The core data flow is:

```text
User
  -> SellerMembership / StoreMembership
  -> Seller / Store
  -> SellerListing
  -> InventoryItem
  -> StockLocation

Customer
  -> CustomerOrder
  -> SellerSuborder
  -> OrderLine
  -> SellerListing
  -> Immutable snapshots
```

Cross-domain ownership remains intentionally strict:

- Identity and access owns authorization identities and grants.
- Seller/store management owns seller, store and memberships.
- Catalog owns global product and variant canonicals.
- Listings owns seller offers.
- Inventory owns stock and reservations.
- Orders owns commercial ordering records and captures.
- Idempotency actor and operation scope is cross-cutting. `ACTOR_SCOPE` is consistently modeled as a conceptual entity for human users, service/provider operations and system workflows, while the resulting resource remains managed by the domain that owns that resource.

The future payments, fulfillment and settlement modules must reference stable identities from these modules. They must not copy mutable names or commercial values into their own records as if those values were authoritative.

Future modules may create purpose-specific immutable snapshots or event records for payment, refund, return or settlement evidence. Copied values remain historical capture data and must not replace or mutate the live catalogue, address or order records.

Support Management is also a future module outside the six core domains. It may own `SUPPORT_CASE` and `SUPPORT_TEAM` concepts, but this ERD does not include or define their core ERD data model.

## 11. Cardinality and optionality notes

| Relationship | Conceptual cardinality | Status |
|---|---|---|
| User—Session | 1—many | Core |
| User—Customer | 0—1 to 0—1 provisional, or 1—many persona relationship | **PROVISIONAL — ADR APPROVAL REQUIRED** identity/persona model |
| Customer—CustomerProfile | 0—1 to 0—1 | **PROVISIONAL**; source documents do not establish mandatory profile cardinality |
| User—SellerMembership | 1—many | Core |
| Seller—SellerMembership | 1—many | Core |
| User—StoreMembership | 1—many | Core |
| Store—StoreMembership | 1—many | Core |
| User—ActorScope | 0—many human-origin scopes | Cross-cutting; service, provider and workflow scopes do not require a User |
| Role—RolePermission—Permission | Many—many through assignment | Conceptual assignment; scope model remains policy-dependent |
| Seller—Store | 1—many | Provisional under ADR-014 |
| Store—StoreLocation | 1—many; every location belongs to exactly one store | Provisional under ADR-004 |
| GlobalProduct—Variant | 1—many | Required direction |
| GlobalProduct—Category | Many—many or 1—many | Provisional taxonomy model |
| GlobalProduct—SellerListing | 1—many | Core |
| Variant—SellerListing | 0—many or 1—many | Provisional under ADR-015 |
| Store—SellerListing | 1—many | Core |
| Store—StockLocation | 1—many | Provisional under ADR-004 |
| Listing—InventoryItem | 1—many | Core, permits locations |
| Variant—InventoryItem | 1—many or optional | Provisional under ADR-015 |
| StockLocation—InventoryItem | 1—many | Core direction |
| InventoryItem—Reservation | 1—many | Core |
| InventoryItem—Movement | 1—many | Core |
| InventoryItem—InventoryBalance | 1—0 or 1—1; every balance belongs to exactly one item | Conditional under ADR-017 |
| ActorScope—IdempotencyKey | 1—many cross-cutting entity relationship | Human user, service/provider operation or system workflow actor scope |
| IdempotencyKey—ResultingResource | 0—1 or 1—1 typed by operation | Conceptual typed reference; order, reservation or another supported resource |
| Customer—CustomerOrder | 1—many | Core |
| CustomerOrder—SellerSuborder | 1—many | Core |
| Store—SellerSuborder | 1—many | Core |
| SellerSuborder—OrderLine | 1—many | Core |
| SellerListing—OrderLine | 1—many | Core |
| OrderLine—Snapshot | 1—many append-only revisions; initial snapshot required | Provisional under ADR-016 |
| Suborder—SellerStoreSnapshot | 1—many append-only revisions; initial snapshot required | Provisional under ADR-016 |
| ParentOrder—AddressSnapshot | 1—many append-only revisions; initial snapshot required | Provisional under ADR-016 |

## 12. Integrity constraints

1. Seller membership does not automatically grant access to every store.
2. Store membership does not grant seller-owner authority.
3. Every seller listing must belong to the correct store and global product.
4. Inventory must match the listing, variant representation and stock location.
5. Reservation consumption must be idempotent.
6. Concurrent checkout must not oversell stock.
7. Parent orders may contain multiple seller suborders.
8. Every seller suborder belongs to exactly one store.
9. Every order line belongs to exactly one seller suborder.
10. Historical order snapshots must not change when live catalogue or address records change.
11. Historical records must not be silently deleted.

Additional integrity requirements:

- Store/listing/variant cross-references must be enforced by domain workflows and, where feasible, database constraints.
- Listing, product or variant retargeting must use a lifecycle transition, not silent in-place mutation.
- Inventory quantity and movement updates must commit together or use explicit compensation.
- The unique replay scope for an idempotency key must include actor and operation context. A key may be new, processing, completed or failed and must preserve the resulting resource reference for replay.
- The idempotency typed resource reference must resolve to an existing supported resource when one exists, belong to the applicable actor, operation and resource scope, and replay the same authorized outcome rather than target or expose an unrelated resource. Deletion, retention and tombstone behavior must preserve or safely explain the historical replay result.
- The logical or physical design must define whether a typed reference is represented by validated correlation fields, an approved generic-reference mechanism or one or more modeled relationships. Resource existence and unauthorized-cross-resource prevention must not rely solely on the textual type/name.
- Snapshot revisions must be append-only. Initial revisions and recreated revisions require a prior-revision link, reason and actor; no snapshot row may be silently updated.
- Every delivery-address snapshot is owned at the parent-order capture level in this provisional model. Seller-suborder address ownership remains unresolved and must not be inferred.
- Membership revocation must recheck authorization for live sessions and queued work.
- Suborders and order lines should remain linked to the parent and store that originally governed them.
- Provider identifiers must be distinct from internal identifiers.
- Commercial snapshots must remain resolvable for the approved retention period.

## 13. Unresolved ADR dependency table

| ADR | Relevant unresolved relationship or policy | Status |
|---|---:|---|
| ADR-001 | Canonical global-product/listing/inventory ownership and identifiers | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-002 | Soft hold, decrement-on-reservation or decrement-on-confirmation; expiry and reclaim policy | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-003 | Parent/suborder/line state machines and transition authority | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-004 | Store/address/location geography, PostGIS scope, SRID, geocoding and service areas | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-014 | Seller/store governance, ownership and the final membership-authority model | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-015 | Whether variants are required, optional or variant-specific; listing/variant/inventory mapping | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-016 | Snapshot scope, integrity, versioning and retention | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-017 | Movement, balance derivation and correction model | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-006 | Ledger account, journal and financial precision policy affecting snapshot settlement values | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-007 | Refund, fee and tax allocation policy affecting financial snapshot components | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-010 | Privacy and retention obligations, including qualified tax, legal and agricultural review dependencies | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-011 | Backup, restoration, data-retention objectives and monitoring | **PROVISIONAL — ADR APPROVAL REQUIRED** |
| ADR-018 | Financial trace and correlation requirements for payment, refund, return and ledger records | **PROVISIONAL — ADR APPROVAL REQUIRED** |

The current ERD marks no pending decision as approved.

## 14. Excluded future modules

The following modules are future dependencies only:

- Payments and refunds
- Double-entry ledger
- Settlement and payout
- Returns and inventory disposition
- Delivery and delivery assignments
- Notifications
- Audit and security events
- Outbox and external reconciliation
- Support Management, including `SUPPORT_CASE`, `SUPPORT_TEAM` ownership and individual-handler assignment

These modules may reference stable `Customer`, `Seller`, `Store`, `SellerSuborder`, `OrderLine`, `SellerListing`, `InventoryItem` and snapshot identities, but they must not copy mutable values as if those values were authoritative.

These future modules must remain outside the core entity and relationship diagrams. Their records, workflows and financial semantics are not approved simply because stable identity references are shown in the overview.

A `SUPPORT_CASE` may initially be unassigned, may be owned or queued by a `SUPPORT_TEAM`, and may later have an individual handler. Team ownership and individual handling are distinct future-module concepts; case ownership must not automatically grant access to unrelated customer records.

Detailed financial, refund, ledger, settlement, return and support-case cardinalities remain out of scope until their respective governance and authorization decisions are approved.

## 15. Open design questions

1. Is `Customer` a unique persona of `User`, or can one user hold multiple personas?
2. Should a store have one primary location or many stock/delivery locations?
3. Is category assignment hierarchical, multi-category or only a primary category?
4. Is every seller listing variant-specific?
5. Is inventory uniquely scoped by listing, variant and stock location?
6. Does reservation decrement availability immediately or at confirmation?
7. Are inventory balances stored or reconciled solely from movements?
8. Is an order line allowed to have more than one snapshot revision?
9. Is seller/store snapshot versioning required for suborder recreation or only append-only captures?
10. How long must snapshots and their live source identities remain resolvable?
11. What is the authoritative PostGIS geometry type and provider for store/service/delivery locations?
12. How will PII and geospatial address coordinates be separated from immutable address snapshots?
13. What referential behavior applies to historically captured records: restrict, preserve, or tombstone?
14. Is delivery-address snapshot ownership parent-order-only, or may an approved suborder fulfillment model require a separate suborder snapshot?
15. What is the final uniqueness and replay scope for idempotency keys across web, Android and background workflows?
16. May support cases be initially unassigned, and what team and individual-handler assignment lifecycle is approved?

## 16. Final review checklist

- [ ] User, customer and platform identity distinctions are approved
- [ ] Seller/store/membership authority model is approved
- [ ] Global-product, variant and listing ownership is approved
- [ ] Listing/store/variant consistency is enforced
- [ ] Stock location and inventory scope are approved
- [ ] Reservation and overselling invariant is approved
- [ ] Inventory movement/balance model is approved
- [ ] Parent/suborder/line lifecycle is approved
- [ ] Snapshot scope, integrity and retention are approved
- [ ] PostGIS scope and address/coordinate policy is approved
- [ ] Historical delete/tombstone behavior is approved
- [ ] Future payment/refund/ledger modules remain outside this ERD scope
- [ ] No unresolved ADR is marked approved
- [ ] Mermaid cardinalities and optionalities were re-read

## 17. Transaction and lifecycle note

Checkout and inventory operations require coordinated database transactions or explicit compensation workflows.

The conceptual approach is:

1. Within PostgreSQL, validate inventory and create or renew the required reservation.
2. Create or advance the parent order, suborders and order lines as one consistent workflow.
3. Capture immutable commercial and address snapshots.
4. Persist an idempotency key and durable workflow/outbox state.
5. Commit the required local database state.
6. Initiate the external payment operation outside the PostgreSQL transaction.
7. Process provider responses and webhooks through provider identity, event identity and idempotency checks.
8. Reconcile or compensate partial failures when the provider operation, reservation, order or local workflow does not complete consistently.

An external payment-provider API call must not be included in a PostgreSQL transaction. The database transaction boundary is only for local records and durable workflow state.
