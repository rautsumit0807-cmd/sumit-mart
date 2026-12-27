# KisanMart — Phase 22.1.1 Final Architecture Review

Status: **Conditionally accepted**

Review basis: The repository contains no prior Phase 22 architecture proposal or review-feedback document (only the React/Vite README was present). This review therefore synthesizes the directions and requirements stated in the Phase 22.1.1 request. It does not claim to reconstruct omitted sections 1–12 or prior approvals; those source artifacts must be supplied and reconciled before this document is treated as final historical traceability.

## 1. Final architecture overview

KisanMart retains the existing React + Vite application and the planned modular monolith rather than replacing or recreating either. The web application remains the current React/Vite experience; backend evolution and future Android compatibility are expected to occur through versioned REST APIs shared across clients.

The proposed backend is a NestJS modular monolith: modules are independently designed and bounded, but initially deployed together. PostgreSQL/PostGIS is the system of record for transactional, relational and geospatial data. External integrations (identity, messaging, payment, maps, settlement, etc.) are isolated behind interfaces. This is an architecture direction, not authorization to introduce backend code or migrations in this phase.

The architecture is organized around:

- **Global products:** platform-governed canonical product/catalog definitions.
- **Product variants:** sellable/configurable variants of a global product, governed in the catalog and referenced by listings/inventory where the variant is the traded unit.
- **Seller/store relationships:** an explicit seller organization and the stores through which it operates; store membership, ownership and authority must be distinguishable.
- **Seller listings:** a seller's offer for a global product, including listing attributes and commercial terms.
- **Inventory:** seller/store/location-specific stock and reservation state, linked to listings and, when applicable, variants rather than substituting for products or listings.
- **Immutable commercial snapshots:** point-in-time catalog, listing, variant and pricing data copied or referenced in an integrity-preserving form when an order/return/settlement record is created.
- **Inventory movements:** append-only or immutable-equivalent recorded changes to stock, reservations and reconciled adjustments.
- **Parent customer orders:** the customer's commercial/order-of-record spanning one or more sellers.
- **Seller suborders:** seller-specific fulfillment units derived from a parent order.
- **Order lines:** product/listing/quantity/price instances within suborders.
- **Financial traceability:** payment, allocation, refund, return and ledger references that preserve the path from customer money to suborder/line settlement and reversal.

## 2. System architecture

```mermaid
flowchart LR
    Web["Existing React + Vite web app"] --> GW["Versioned REST API gateway / facade"]
    Android["Future Android client"] --> GW

    GW --> IAM["Identity & Access"]
    GW --> CAT["Catalog"]
    GW --> LOC["Location / PostGIS"]
    GW --> ORD["Orders"]
    GW --> INV["Inventory"]
    GW --> PAY["Payments"]
    GW --> LED["Ledger / Settlement"]
    GW --> RTS["Returns"]
    GW --> NOTIF["Notifications"]
    GW --> ADM["Administration / Audit"]

    CAT --> DB[(PostgreSQL / PostGIS)]
    LOC --> DB
    ORD --> DB
    INV --> DB
    PAY --> DB
    LED --> DB
    RTS --> DB
    IAM --> DB
    NOTIF --> DB
    ADM --> DB

    PAY --> PSP["Approved payment provider / future integration"]
    NOTIF --> MSG["Approved messaging providers"]
    LOC --> MAP["Approved geospatial provider"]
    PSP --> PAY
    MSG --> NOTIF
    MAP --> LOC

    ADM --> OBS["Monitoring / audit / reconciliation"]
    PAY --> OBS
    LED --> OBS
    ORD --> OBS
    INV --> OBS
    RTS --> OBS
```

Arrows to external providers describe future integration boundaries and do not authorize a provider, deployment or payment change.

## 3. Updated conceptual ERD

```mermaid
erDiagram
    CUSTOMER ||--o{ CUSTOMER_ORDER : places
    CUSTOMER_ORDER ||--|{ SELLER_SUBORDER : contains
    SELLER ||--o{ SELLER_STORE : operates
    SELLER_STORE ||--o{ STORE_MEMBERSHIP : assigns
    USER ||--o{ STORE_MEMBERSHIP : holds
    SELLER_STORE ||--o{ SELLER_SUBORDER : fulfills
    SELLER_STORE ||--o{ SELLER_LISTING : publishes
    GLOBAL_PRODUCT ||--o{ SELLER_LISTING : represented_by
    GLOBAL_PRODUCT ||--o{ PRODUCT_VARIANT : has
    PRODUCT_VARIANT o|--o{ SELLER_LISTING : offered_as
    SELLER_LISTING ||--o{ INVENTORY_ITEM : has
    INVENTORY_ITEM ||--o{ INVENTORY_RESERVATION : reserves
    INVENTORY_ITEM ||--o{ INVENTORY_MOVEMENT : records
    SELLER_LISTING ||--o{ ORDER_LINE : priced_as
    SELLER_SUBORDER ||--|{ ORDER_LINE : contains
    ORDER_LINE ||--o| ORDER_LINE_SNAPSHOT : captures
    CUSTOMER_ORDER ||--o| DELIVERY_ADDRESS_SNAPSHOT : ships_to
    SELLER_SUBORDER ||--o| SELLER_STORE_SNAPSHOT : fulfills_as
    ORDER_LINE_SNAPSHOT ||--o| SELLER_STORE_SNAPSHOT : captured_from
    ORDER_LINE_SNAPSHOT ||--o{ TAX_SNAPSHOT : captures
    ORDER_LINE_SNAPSHOT ||--o{ DISCOUNT_SNAPSHOT : captures
    CUSTOMER_ORDER ||--o{ PAYMENT_ALLOCATION : allocates
    SELLER_SUBORDER ||--o{ PAYMENT_ALLOCATION : receives
    ORDER_LINE ||--o{ PAYMENT_ALLOCATION : receives
    CUSTOMER_ORDER ||--o{ PAYMENT_ATTEMPT : attempts
    PAYMENT_ATTEMPT ||--o{ PAYMENT_EVENT : emits
    PAYMENT_ATTEMPT o|--o{ PAYMENT_ALLOCATION : funds
    CUSTOMER_ORDER ||--o{ REFUND : refunds
    SELLER_SUBORDER ||--o{ REFUND_ALLOCATION : allocated_to
    ORDER_LINE ||--o{ REFUND_ALLOCATION : allocated_to
    REFUND ||--|{ REFUND_ALLOCATION : contains
    SELLER_STORE ||--o{ PAYOUT_RUN : receives
    PAYOUT_RUN ||--|{ PAYOUT_ATTEMPT : contains
    PAYOUT_ATTEMPT ||--o{ RECONCILIATION_ITEM : reconciled_by
    PAYMENT_ATTEMPT ||--o{ RECONCILIATION_ITEM : reconciled_by
    PAYMENT_EVENT ||--o{ RECONCILIATION_ITEM : corroborates
    LEDGER_JOURNAL ||--|{ LEDGER_ENTRY : balanced_by
    LEDGER_JOURNAL ||--o{ RECONCILIATION_ITEM : reconciles
    LEDGER_ENTRY ||--o{ REFUND_ALLOCATION : traces
    LEDGER_ENTRY ||--o{ RETURN_ALLOCATION : traces
    ORDER_LINE ||--o{ RETURN_ITEM : may_return
    RETURN ||--|{ RETURN_ITEM : contains
    SELLER_SUBORDER ||--o{ RETURN : processes
    CUSTOMER_ORDER ||--o{ RETURN : initiated_from
    RETURN ||--|{ RETURN_ALLOCATION : contains
    RETURN_ALLOCATION }o--o| LEDGER_ENTRY : references

    SELLER {
        id seller_id
    }
    SELLER_STORE {
        id store_id
        id seller_id
        string status
    }
    STORE_MEMBERSHIP {
        id membership_id
        id user_id
        id store_id
        string role
    }

    GLOBAL_PRODUCT {
        id global_product_id
        string canonical_name
        string status
    }
    PRODUCT_VARIANT {
        id variant_id
        id global_product_id
        string sku_or_attributes
        string status
    }
    SELLER_LISTING {
        id listing_id
        id global_product_id
        id variant_id
        id store_id
        string status
    }
    INVENTORY_ITEM {
        id inventory_item_id
        id listing_id
        id variant_id
        id store_id
        id location_id
        decimal available_quantity
    }
    INVENTORY_RESERVATION {
        id reservation_id
        id inventory_item_id
        decimal quantity
        timestamp expires_at
        string state
    }
    INVENTORY_MOVEMENT {
        id movement_id
        id inventory_item_id
        string movement_type
        decimal quantity_delta
        string reason
        timestamp occurred_at
    }
    CUSTOMER_ORDER {
        id parent_order_id
        id customer_id
        string status
        string currency
    }
    SELLER_SUBORDER {
        id suborder_id
        id parent_order_id
        id store_id
        string status
    }
    ORDER_LINE {
        id order_line_id
        id suborder_id
        id listing_id
        decimal quantity
    }
    ORDER_LINE_SNAPSHOT {
        id snapshot_id
        id order_line_id
        json immutable_catalog_value
        json immutable_listing_value
        json immutable_variant_value
        json immutable_price_value
        timestamp captured_at
    }
    SELLER_STORE_SNAPSHOT {
        id seller_store_snapshot_id
        id seller_id
        id store_id
        json immutable_seller_store_value
        timestamp captured_at
    }
    DELIVERY_ADDRESS_SNAPSHOT {
        id delivery_address_snapshot_id
        id parent_order_id
        json immutable_address_value
        timestamp captured_at
    }
    TAX_SNAPSHOT {
        id tax_snapshot_id
        id order_line_snapshot_id
        json immutable_tax_value
        timestamp captured_at
    }
    DISCOUNT_SNAPSHOT {
        id discount_snapshot_id
        id order_line_snapshot_id
        json immutable_discount_value
        timestamp captured_at
    }
    PAYMENT_ATTEMPT {
        id payment_attempt_id
        id parent_order_id
        string provider_reference
        string state
        decimal amount
        string currency
    }
    PAYMENT_EVENT {
        id payment_event_id
        id payment_attempt_id
        string provider_event_id
        string event_type
        timestamp occurred_at
    }
    PAYOUT_RUN {
        id payout_run_id
        id store_id
        string state
        timestamp initiated_at
    }
    PAYOUT_ATTEMPT {
        id payout_attempt_id
        id payout_run_id
        string provider_reference
        string state
        decimal amount
        string currency
    }
    RECONCILIATION_ITEM {
        id reconciliation_item_id
        id payment_attempt_id
        id payment_event_id
        id payout_attempt_id
        id ledger_journal_id
        string status
        string exception_reason
    }
    PAYMENT_ALLOCATION {
        id allocation_id
        id parent_order_id
        id suborder_id
        id order_line_id
        id payment_attempt_id
        decimal amount
        string currency
    }
    REFUND {
        id refund_id
        id parent_order_id
        decimal amount
        string currency
        string status
    }
    REFUND_ALLOCATION {
        id refund_allocation_id
        id refund_id
        id suborder_id
        id order_line_id
        decimal amount
        string currency
    }
    LEDGER_JOURNAL {
        id journal_id
        string currency
        string status
    }
    LEDGER_ENTRY {
        id entry_id
        id journal_id
        string account
        decimal amount
        string posting_side
    }
    RETURN {
        id return_id
        id parent_order_id
        id suborder_id
        string status
        string reason
    }
    RETURN_ITEM {
        id return_item_id
        id return_id
        id order_line_id
        decimal quantity
        string disposition
    }
    RETURN_ALLOCATION {
        id return_allocation_id
        id return_id
        id suborder_id
        id order_line_id
        decimal amount
        string currency
    }
```

The ERD is conceptual, not SQL or a physical schema. Cardinalities require ADR decisions in data-model review.

### Relationship and snapshot rules

- A seller may operate multiple stores. Store membership is time-bounded and role-specific; seller-wide and store-wide authority must not be conflated.
- Suborders and store-owned listings/inventory are associated with the fulfilling store. Seller-level reporting may aggregate stores, but authorization is evaluated against the relevant store unless an explicitly approved seller-level privilege exists.
- A global product may have variants. A listing may offer a variant (or, if an approved catalog model allows, a base product without variant); inventory is associated consistently with the listing and variant actually sold.
- Immutable snapshots preserve the catalog/listing/variant identity and commercial values that governed an order line at capture time. Later listing, catalog or price changes must not mutate the snapshot.
- Snapshots should be tamper-evident or append-only/equivalent, versioned and retained according to financial and legal policy. Snapshot references must remain resolvable for the supported audit and dispute-retention period.
- Payment attempts, provider events, payouts and reconciliation items are distinct records so that retries, partial failures and provider outcomes remain traceable rather than overwriting one another.
- Immutable seller/store, delivery-address, tax and discount snapshots are separate integrity-preserving captures: a suborder capture preserves the seller/store context, the parent order capture preserves the delivery address, and line capture data preserves tax and discount components.

### Inventory listing/variant consistency invariant

For every sellable inventory item:

1. `INVENTORY_ITEM.store_id`, `store_id` on `SELLER_LISTING`, and the store that owns or operates the inventory scope must agree.
2. `INVENTORY_ITEM.listing_id` must identify a listing whose `global_product_id` is the variant's parent global product.
3. `INVENTORY_ITEM.variant_id` must equal `SELLER_LISTING.variant_id` (or both must be the approved "no variant" representation); the records must not be able to reference different variants.
4. Writes that change a listing variant or inventory variant must fail atomically or be represented as an explicit end/new-record lifecycle, never as silent in-place retargeting.

The invariant must be enforced by domain/application workflow and, where the approved physical model permits, database constraints. Cross-model variant conflicts are reconciliation exceptions, not an availability or pricing inference.

## 4. Catalog, listing and inventory separation

- **Global product:** canonical, platform-governed product identity and attributes. It is not automatically a seller offer.
- **Product variant:** sellable/identifiable variant of a global product, such as configured attributes or a variant/SKU model approved by catalog governance.
- **Seller listing:** seller-specific representation of a global product, with seller-controlled commercial and descriptive fields, subject to policy and moderation.
- **Inventory:** physical or managed stock associated with a seller listing, store/location and, where applicable, product variant. Availability is not a property to copy blindly into listing or product records.
- **Seller/store:** seller is the commercial organization; store is the operating location or business unit. Store memberships grant scoped authority and must be distinguishable from seller ownership.
- Listing and inventory lifecycle changes must be auditable and must not allow a listing to silently become a different global product.

## 4.1 Immutable snapshots

At checkout/line capture or another explicitly approved point, create immutable snapshots of the product, variant, listing and commercial values needed to reconstruct the order. At minimum, the design must consider canonical identity, variant attributes, listing offer identity, title/description values used, quantity, unit price, discounts, taxes/fees/components, currency and capture timestamp. Seller/store identity and state, delivery-address data, and componentized tax and discount values are represented as separate immutable snapshot entities rather than inferred from current seller/store, customer-address or pricing records. Snapshots must not be rewritten when source records change.

Snapshot changes or recreations require a new version linked to the original, reason and actor. Order display and financial settlement should use the captured values as an integrity-protected source; source-record lookup is for current presentation, not silently changing historical terms.

## 5. Order model

A customer-facing parent order is the parent commercial record for the customer's checkout. It may contain one or more seller suborders. A suborder belongs to one seller and contains order lines. Fulfillment, cancellation and seller settlement should operate primarily at suborder/line scope while parent-level customer and payment states are coordinated at parent scope.

Parent order, suborder and line states must be explicitly modeled to avoid deriving them ambiguously. Cross-scope transitions require an orchestrated, idempotent workflow and audit trail.

## 6. Payments, allocations and ledger

Payment attempts represent each initiation/retry and retain provider and internal references and state. Provider callbacks, webhooks or API responses are represented as payment events and must be deduplicated and authenticity-checked; events must not be overwritten as attempts change. Payout runs group payout work, while payout attempts represent individual provider or retry attempts and their outcomes. Reconciliation items correlate payment attempts/events, payout attempts and ledger journals and record matched or exception state; unresolved items must not be silently inferred away.

### Payment allocations

Payment allocations must exist at appropriate scopes:

- **Parent-order allocation:** aggregate amount and payment intent/transaction association.
- **Seller-suborder allocation:** amount attributable to that suborder.
- **Order-line allocation:** amount attributable to taxes/fees/components only when required for traceable settlement/refund; the allocation model must define whether a line allocation is gross, net or one of several components.

Allocations must reconcile to the parent amount and cannot be silently “inferred” for settlement or refund.

### Double-entry ledger

All ledger journals are balanced per currency. Currency is a journal invariant, and every journal must have offsetting debit and credit totals (or the organization's explicitly approved representation of signed entries). No journal may be partially posted. Corrections use controlled reversal journals or approved adjustment journals; deletion or in-place mutation is prohibited for posted journals.

Reconciliation compares provider/payment records, allocations, journals and settlement outcomes. Exceptions must be visible, owned and resolvable. Ledger and provider settlement decisions require approval before implementation.

### Refund traceability

A refund links from the parent order and allocates to suborder(s) and order line(s), with reversals/entries in the ledger. Multiple refunds, partial refunds and cross-seller allocations must be representable without losing original payment trace or changing the original journal. Allocation rules, fees/taxes and provider limitations are unresolved ADR items.

### Financial traceability

The financial record chain must preserve, and support reconciliation of:

- the parent-order and suborder/line commercial values, including immutable snapshot references;
- payment or provider transaction identity and parent/suborder/line payment allocations;
- refunds and their parent/suborder/line allocations;
- return approvals/items/allocations and inventory dispositions;
- ledger journals and entries that debit/credit the approved accounts; and
- settlement/adjustment/reversal references to the original financial records.

References must be durable and searchable by parent order, suborder, line, payment/refund/return, provider transaction and ledger journal/entry. Provider identifiers and internal identifiers are distinct. Reconciliation must detect missing, duplicate or orphaned links and must not overwrite the original sale or payment trace. The implementation should be able to reproduce the customer amount, seller allocation, fees/taxes and ledger impact for an audit period from retained records and approved policies.

Where a single ledger entry, payment or allocation cannot be represented as a direct reference, an approved trace/correlation record may link the objects; the record itself must be immutable or append-only and reconcile to the same scopes.

## 7. Inventory reservations

Reservations must have:

- A globally unique reservation ID.
- Inventory item and requested quantity.
- State and reason.
- Expiry timestamp and renewal/release policy.
- Checkout/order/payment/tenant attribution where applicable.
- Concurrency protection using database/transactional safeguards appropriate to the physical inventory model.
- Append-only or otherwise auditable history of create, renew, consume, release and expire operations.
- Record inventory movements for receipts, allocations/reservations, consumption, releases, expiries, adjustments, returns, corrections and reversals.
- Movement records identify source/operation, inventory item, quantity and direction/reason; controlled corrections and reversals link to the movement they affect rather than deleting history.

Availability must not be decremented by a reservation alone unless the approved invariant says so. Expired reservations must be reclaimed safely and be idempotent. Compensation must handle crashes between reservation creation, order creation and payment.

## 7.1 Inventory movements and audit

Inventory balances must be derivable or reconcileable from opening values and inventory movements plus the approved reservation model. Concurrent stock changes require transaction/concurrency protection and repeatable or serialized processing for the affected inventory item. Movement history must preserve who/what initiated it, business reference, before/after or delta, reason, timestamp and reversal/correction link. Privileged adjustments are controlled operations and may require dual approval.

## 7.2 Returns

The return model includes the original parent order, seller suborder, order lines and captured quantities/prices. A return may contain multiple items/dispositions and may be partial. Inventory disposition (restock, quarantine, damaged, disposal or other approved outcomes) must create traceable inventory movements and must not automatically restock goods.

Return approvals, customer refunds and inventory disposition are separate concerns that may proceed at different times. Each return allocation is linked to its parent/suborder/line, refund/payment allocation where applicable and reversal ledger entries. The design must preserve original sale traceability and prevent a return or restock from changing the original immutable order snapshot.

## 8. Modules and boundaries

| Module | Responsibility | Must not own |
|---|---|---|
| Identity & Access | identities, roles, delegations, sessions | catalog policy or order settlement |
| Seller / Store | seller/store identities and membership | global catalog governance |
| Catalog | global products, taxonomy, moderation | seller stock or offer policy |
| Listings | seller listings and commercial offer fields | global product canonicalization |
| Inventory | stock, reservations, expiry, audit | customer order pricing policy |
| Orders | parent orders, suborders, lines, transitions | payment-provider transport |
| Payments | intents, provider events, allocations | general ledger account policy |
| Ledger / Settlement | journals, balances, reconciliation, reversals, financial trace links | provider-specific protocol |
| Fulfillment | seller/dispatch states | inventory authoritative totals by itself |
| Returns | return requests/items/disposition, refund coordination | automatic restock or ledger posting authority |
| Notifications | templated delivery and delivery state | business authorization decisions |
| Location / PostGIS | geospatial entities and queries | route or road-network authority |
| Administration | privileged workflows and audit presentation | bypass of domain authorization |

Module boundaries are logical. The modular monolith may share infrastructure and a database, but cross-module writes require explicit application workflows and invariants rather than uncontrolled cross-module table access.

## 9. Security and authorization

### Store-boundary controls

- Every protected store/seller operation requires both user role and store/seller membership/ownership.
- Object-level authorization is mandatory; route role checks alone are insufficient.
- Cross-store tests must prove that seller A cannot read or mutate seller B's listings, inventory, suborders, refunds or privileged settings.
- Include parent-order and line authorization tests where a parent order spans stores.
- Cross-store tests must include sibling stores, same-seller stores and unrelated stores: users must not read or mutate listings, inventory, movements, suborders, snapshots, returns or settlements outside authorized store scope.
- Store membership changes must revoke or scope authority promptly; seller-level roles and store-level roles must have explicit, tested semantics.
- Authorization decisions should be centralized or consistently tested and logged for sensitive operations.

### Privileged operations

Privileged operations require explicit privilege, least privilege, step-up authentication where risk warrants, two-person approval where the action is financially sensitive or irreversible, and immutable audit records. Examples include ledger corrections, settlement override, refund override, account/role changes and sensitive configuration.

### API and client controls

- Versioned REST API contracts and backward compatibility policy.
- Strong authentication, authorization, input validation and rate limiting.
- Secrets not in source or client code; provider credentials and signing material protected.
- Android and web clients consume documented versioned APIs; no client-only security assumptions.
- Security review is required; no claim is made that a review has occurred.

## 10. Failure recovery, backup and operations

### Failure recovery

- Idempotency keys are required for state-changing external/provider operations and crash-sensitive workflows.
- Provider webhooks/events require authenticity checks, deduplication and replay handling.
- Reservation, order, payment and ledger workflows must define compensating actions and failure states.
- Cross-module failures must not create stranded reservations or inconsistent paid-unrecorded states.
- Financial trace links must survive partial failures and be recoverable to the parent order/suborder/line, payment/refund/return allocation and ledger journal.
- Return, refund and inventory-disposition failures must have compensating/reconciliation workflows and must not silently restock or refund twice.
- Recovery procedures require reproducible tests and evidence, not only documentation.

### Backup and restoration

- Define backup scope, encryption, retention, restore objectives and ownership.
- PostgreSQL/PostGIS restore procedures and application consistency checks must be tested.
- Provider data, object storage and secrets dependencies must be included in restoration planning.
- Restoration tests must cover data integrity, geospatial data and transaction reconciliation.
- No claim is made that a backup or restoration test has been completed.

### Monitoring and runbooks

- Monitor API availability/latency/errors, job/queue failures, inventory reservation expiry/release, payment/provider event lag, ledger imbalance/reconciliation exceptions and privileged operations.
- Alert ownership and escalation paths must be defined.
- Runbooks are required for payment mismatch, provider outage, ledger imbalance, stuck reservations, database restore, security incident and geographic/search degradation.
- Sensitive fields must be redacted from logs and telemetry.

## 11. Legal, tax, privacy, payment and agricultural review requirements for India

The following require independent, qualified review. No legal, tax or security approval is asserted:

- Applicability and obligations for marketplaces, intermediaries, seller onboarding and customer terms.
- Tax treatment, GST invoicing, e-invoicing/e-way bill needs where applicable, recordkeeping and seller settlement/tax reporting.
- Privacy and data-protection obligations, consent, purpose limitation, retention/deletion, processor arrangements and breach response.
- Payment regulation/compliance, authorized payment provider/payment flows, refund practices, recordkeeping and settlement responsibilities.
- Agricultural-product rules, regulated goods, food safety/quality, pesticide or produce restrictions, traceability and state/local agricultural requirements applicable to planned categories and operations.
- Geospatial use/licensing, location capture and notification obligations.
- Accessibility and consumer protection requirements relevant to launch.

Evidence of review must identify scope, reviewer, date, findings and approved disposition. Architecture should support policy, consent and audit controls, but those controls do not replace legal advice or approval.

## 12. Architecture decision register

The source proposal and latest review feedback were unavailable in the repository. Decisions below are formal unresolved items required to complete design; "proposed direction" is not approval.

### ADR approval process

An ADR moves to approved only through the following process: the owner/proposer completes the decision analysis and supporting evidence; the identified decision authority (the **approver**) independently reviews the proposal and affected domain/security/compliance concerns; the approver records a signed or otherwise authoritative approval; and the review date is scheduled for later validation. The approver must be explicit and may not be inferred solely from the owner column. The approval date, evidence links or references, and review date are mandatory metadata for every approval record. Pending ADRs remain pending and must not be marked approved.

| Metadata field | Required pending record treatment |
|---|---|
| Approver | Name the accountable decision authority or state **TBD** when authority is not yet established; do not claim approval. |
| Approval date | Record the authoritative approval date only after approval; otherwise state **not approved**. |
| Evidence | Link retained evidence supporting the decision and approval; otherwise state **no approval evidence claimed** rather than implying completion. |
| Review date | Record the scheduled or completed subsequent review date, or **TBD** while no date is set. |

| ID | Classification | Decision / unresolved question | Owner | Options | Decision | Rationale | Approval status |
|---|---|---|---|---|---|---|---|
| ADR-001 | Required before database schema design | Canonical global-product/seller-listing/inventory ownership and identifiers | Product + Data Architecture | Shared identifiers; listing-owned copy; separate catalog/inventory IDs | Pending; proposed direction is separate canonical entities | Separating concerns prevents listing changes becoming product changes | Pending approval |
| ADR-002 | Required before database schema design | Inventory representation and reservation invariant | Inventory Domain + Data Architecture | Reserve as soft hold; decrement at reservation; decrement at confirmation | Pending | Must support concurrency and expiry safely | Pending approval |
| ADR-003 | Required before database schema design | Parent/suborder/line state machines and transition authority | Orders Domain | Independent states; derived states; coordinated state machine | Pending | Cross-seller parent/suborder consistency needs explicit ownership | Pending approval |
| ADR-004 | Required before database schema design | Geospatial entities and PostGIS indexing/query scope | Platform + Domain | Store/customer/location tables; external geocoder authority; hybrid | Pending | India launch scope and licensing not established | Pending approval |
| ADR-014 | Required before database schema design | Seller/store relationship, membership and authority model | Identity + Seller Domain + Security | Seller-level account with stores; independent store accounts; hybrid membership | Pending | Store-bound authorization requires explicit ownership and role semantics | Pending approval |
| ADR-015 | Required before database schema design | Product variant and variant-to-listing/inventory model | Catalog + Listings + Inventory | Variant required; optional base listing; variant-specific inventory | Pending | Sellable identity must remain consistent across catalog, listing and stock | Pending approval |
| ADR-016 | Required before database schema design | Immutable snapshot scope, versioning and retention | Orders + Catalog + Legal/Finance | Full snapshot; integrity hashes with source references; hybrid | Pending | Historical reconstruction and dispute/tax retention require explicit policy | Pending approval |
| ADR-017 | Required before database schema design | Inventory movement and balance derivation model | Inventory Domain + Data Architecture | Append-only movements; snapshot/balance with movement log; event-sourced | Pending | Reconciliation and controlled corrections require an authoritative invariant | Pending approval |
| ADR-018 | Required before payment and settlement implementation | Financial trace, return allocation and ledger-link model | Finance + Orders + Returns | Direct references; separate trace table; event/correlation model | Pending; proposed direct and allocation references require reconciliation | Refund/return and settlement disputes need complete traceability | Pending approval |
| ADR-019 | Required before public launch | Return policy, dispositions and restocking/financial rules | Operations + Legal + Finance | Customer approval; policy engine; manual exception | Pending | Inventory disposition and refunds must not be implicit or unsafe | Pending approval |
| ADR-005 | Required before payment and settlement implementation | Payment account model and settlement participant | Finance + Payments + Legal | Platform-led; provider-led; hybrid | Pending | Impacts funds flow and India compliance | Pending approval |
| ADR-006 | Required before payment and settlement implementation | Ledger account and journal model, including currency precision | Finance + Data Architecture | Signed entries; debit/credit pairs; provider-specific subledgers | Pending; balanced per-currency journals proposed | Regulatory/audit and reconciliation need formal account model | Pending approval |
| ADR-007 | Required before payment and settlement implementation | Refund allocation and fee/tax handling | Finance + Legal + Orders | Gross line allocation; net allocation; component allocations | Pending | Partial refunds across sellers require deterministic traceability | Pending approval |
| ADR-008 | Required before payment and settlement implementation | Reconciliation and reversal policy | Finance + Payments | Automatic matching; operator exception; dual approval | Pending | Controlled reversals and payment-provider truth need an owner | Pending approval |
| ADR-009 | Required before public launch | Payment provider and deployment/commercial arrangements | Executive Sponsor + Legal + Finance | Deferred/decided externally | Pending | No provider or deployment change is authorized in this review | Pending approval |
| ADR-010 | Required before public launch | India legal/tax/privacy/agricultural review scope and approver | Legal/Compliance + Product | External counsel/specialists; internal plus external | Pending | No current evidence of qualified review | Pending approval |
| ADR-011 | Required before public launch | Production backup/restore objectives and monitoring SLOs | Operations + Product | Propose RPO/RTO/SLO per critical workflow | Pending | Launch and continuity controls are unresolved | Pending approval |
| ADR-012 | Required before public launch | Privileged-operation approval and break-glass policy | Security + Finance + Operations | Dual control; step-up; named emergency break-glass | Pending | Financial and operational risk requires explicit controls | Pending approval |
| ADR-013 | Required before public launch | Android API compatibility baseline | Architecture + Mobile | Mobile-first versioned contracts; web-first followed by Android; shared contract tests | Pending | Future Android compatibility must be proven, not assumed | Pending approval |

For records that are approved in the future, also retain supersedes/replaced-by history, approver, approval date, evidence links and review date. The tables above do not establish those fields for any currently pending ADR.

## 13. Explicit items awaiting approval

- Prior proposal sections 1–12 and latest review-feedback artifact.
- Canonical catalog/listing/inventory model and identifiers.
- Seller/store relationship, membership and store-level authority model.
- Product variant model and variant-to-listing/inventory mapping.
- Immutable snapshot scope, versioning, integrity and retention.
- Inventory movement model and authoritative balance derivation.
- Financial traceability model across payment, refund, return and ledger records.
- Return policy, disposition and restocking rules.
- Inventory reservation invariant, expiry/renewal and concurrency strategy.
- Parent/suborder/line state ownership and transitions.
- PostGIS scope and geospatial licensing/provider choices.
- Payment and settlement account model.
- Ledger account/chart, precision and journal reversal policy.
- Refund allocation rules for fees, taxes and partial/cross-seller refunds.
- Provider selection and funds-flow/compliance decision.
- India legal, tax, privacy, payment and agricultural review and documented approval.
- Cross-store and privileged-operation acceptance test evidence.
- Backup/restore objectives and completed restoration exercise.
- Monitoring SLOs, alert ownership and runbooks.
- Android API compatibility baseline.

## 14. Final status

**Conditionally accepted**, for the following reasons:

- The proposed React + Vite application, NestJS modular monolith, PostgreSQL/PostGIS, versioned REST API and future Android directions are preserved.
- The added cross-domain requirements for catalog separation, parent/suborder/line orders, allocations, ledger, reservations, refunds, authorization and operations are consistent with the requested architecture direction.
- Acceptance is conditional because the source proposal and latest review feedback were not present, numerous decisions remain unresolved, and legal/tax/privacy/payment/agricultural reviews and security/backup evidence are not claimed or available.
- The status is not accepted for database schema design, payment/settlement implementation or public launch until the classification gates and ADR approvals are complete.
- The status would be rejected if the source proposal contained incompatible prior decisions; reconciliation is required once those artifacts are supplied.

### Public-launch gates

Public launch must remain gated on, at minimum:

- completed and evidenced security review and cross-store authorization acceptance evidence, including the required sibling-store, same-seller-store and unrelated-store tests;
- completed and evidenced backup restoration exercises, including application consistency and financial/geospatial reconciliation checks; and
- retained compliance evidence for applicable India legal, tax, privacy, payment and agricultural requirements, with scope, qualified reviewer, review date, findings and approved disposition.

These gates are mandatory even when related ADRs are otherwise approved. This document makes no claim that any of these gates has been completed.
