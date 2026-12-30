# KisanMart — Phase 22.1.2 Roles and Permissions Architecture

Status: **Proposed architecture; not approved for implementation or launch**

Document basis:

- Existing React + Vite + JavaScript application.
- Planned NestJS modular monolith, PostgreSQL/PostGIS, versioned REST APIs and future Android compatibility identified in `KisanMart-Phase-22.1.1-Final-Architecture-Review.md`.
- Existing UI is a prototype/ demo and must not be treated as an authorization boundary.
- Phase 22.1.1 remains conditionally accepted and unresolved decisions remain unresolved. This document does not approve any ADR or public-launch gate.

## 1. Design principles

1. **Identity, role and membership are separate concepts.**
   - A user is authenticated by the Identity & Access module.
   - A platform role grants a platform-wide capability.
   - A seller membership grants authority inside a seller organization.
   - A store membership grants authority inside a specific store.
   - A customer role grants authority over a customer's own account and orders.

2. **Authorization is RBAC plus resource scope.** A role provides permitted action types, while ownership and scope determine whether the specific object is in that user's authority.

3. **The backend is authoritative.** Frontend route hiding, button removal or browser checks are usability controls only. Every protected API operation must perform server-side authentication and authorization.

4. **Default deny applies everywhere.** An omitted role grant, unknown membership state or missing resource relation must produce denial.

5. **Least privilege applies by default.** Roles receive only the permissions needed for their recurring duties. Seller, store and customer data are isolated from unrelated parties.

6. **Sensitive actions require explicit policy.** Financially sensitive, irreversible or privileged operations require step-up authentication and, where this document requires dual control, two independently authorized people.

7. **Every authorization decision is auditable where sensitive.** The audit record must identify the actor, session, action, target, scope, decision, reason code and, when present, approvers and step-up evidence.

## 2. Security model and entities

The proposed authorization model uses the following entities:

| Entity | Purpose |
|---|---|
| `User` | Human or system principal. May hold one or more platform roles and memberships. |
| `Session` | Authenticated session with identity, device/session context and authentication strength. |
| `PlatformRoleGrant` | Assignment of a platform role to a user. |
| `Seller` | Seller organization and contractual/financial participant. |
| `SellerMembership` | A user's relation to a seller, including seller-level role/grant and status. |
| `Store` | Fulfillment/location owned or operated by a seller. |
| `StoreMembership` | A user's relation to a store, including store role/grant and status. |
| `Permission` | Atomic capability, for example `inventory.movement.view` or `refund.approve`. |
| `ResourceScope` | The seller, store, customer, order, listing or other object boundary in which a permission applies. |
| `AuthorizationDecision` | Optional record of a sensitive allow/deny decision and policy reason. |

A store membership must identify both the store and the user's authority. A seller membership must identify the seller separately. A user should not be considered authorized for a store merely because they hold a seller-level role.

## 3. Role definitions and responsibilities

### 3.1 Farmer / Customer

The customer-facing role for an individual purchasing agricultural products or using marketplace services.

Responsibilities:

- Register and maintain their own account, consent and delivery information.
- Browse public catalog and eligible store listings.
- Place and pay for orders.
- View, track and cancel their own eligible orders.
- Request returns and refunds.
- Review, rate or report products and services, subject to platform rules.

This role must never grant visibility into another customer's profile, order, payment, refund or address. Farmer and Customer are treated as one base customer role unless a later decision requires a separate regulated persona.

### 3.2 Seller

A seller organization is the commercial entity and financial participant. Seller authority is exercised through separate seller memberships and, where relevant, store memberships. A seller organization must not be inferred from a user's store membership.

Responsibilities:

- Maintain seller organization identity and required onboarding data.
- Select or request stores and locations within seller authority.
- Provide listings and commercial terms.
- Manage eligible seller-wide listings, inventory, suborders, fulfillment exceptions and returns only through permissions and scopes granted to the membership.
- View seller-level receivables, settlements and reconciliations.
- Maintain separate, auditable seller governance and store governance roles.

The Seller role is a membership category, not an implicit grant to operate every store. Seller users receive only the permissions attached to their membership role and may receive seller-wide scope only for explicitly seller-wide permissions.

#### 3.2.1 Seller Owner

The accountable legal/commercial authority for a seller organization.

- Approves seller-level governance changes and designates Seller Administrators and Store Owners.
- May appoint or revoke Seller Administrators and operational Seller Members within approved seller governance.
- Reviews seller-wide risk, settlement and store status.
- Cannot automatically operate or read every store; store operation requires the applicable store membership or an explicit seller-wide grant.
- Is separate from Store Owner and does not inherit Store Owner authority.

Who appoints the first Seller Owner is resolved during seller onboarding. Subsequent Seller Owner appointments require approval by an existing Seller Owner or an approved platform onboarding governance workflow. A Seller Administrator may appoint Seller Administrators or operational Seller Members only where explicitly delegated, but may not appoint or revoke Seller Owners. No employee or store role may appoint a Seller Owner solely through a store membership.

#### 3.2.2 Seller Administrator

The delegated administrative member of a seller organization.

- Maintains seller profile and onboarding records.
- Assigns and revokes Seller Administrator or operational Seller Member roles only where explicitly delegated.
- Manages seller-level store requests and reporting.
- May appoint or revoke Store Owners only if explicitly delegated by a Seller Owner and the permission's seller scope permits it.
- Cannot appoint or revoke Seller Owner.
- Cannot execute, approve or reverse financial actions solely because it is a seller administrator.
- Does not inherit all stores or sibling-store authority; store operations require active store memberships or an explicitly scoped seller-wide permission.

Seller Owner and Seller Administrator are seller-level membership roles. They must not be confused with the platform Platform Administrator role.

#### 3.2.3 Seller Member

A Seller Member is a distinct operational membership of the seller organization. It is not a Seller Owner or Seller Administrator and receives only explicitly assigned seller-level capabilities.

- Performs delegated seller-level listing, inventory, suborder, return or reporting work.
- May operate a store only through an explicit store membership or an explicitly scoped seller-wide permission.
- Does not manage Seller Owner, Seller Administrator or Seller Member appointments unless a separate, narrower delegation is approved.
- Does not approve or execute financial operations, settlements or privileged refunds solely by holding Seller Member status.
- Does not inherit sibling-store access or Store Owner, Store Manager or Store Staff powers.

Seller Member is appointed and revoked by an existing Seller Owner or Seller Administrator acting only within its delegated seller-membership authority. A Seller Member cannot appoint itself or elevate its own membership.

### 3.3 Store Owner

The accountable authority for a single store. A Store Owner may be a member of multiple stores, but authority is inherited independently per membership.

Responsibilities:

- Manage store profile, operating status and store settings.
- Assign, change and revoke Store Manager and Store Staff memberships.
- Govern listings and inventory published for the store.
- Approve store operational actions under delegated limits.
- Review store suborders, returns, refunds and delivery exceptions.
- Review store settlement reports and escalate financial discrepancies.

Store Owner does not automatically receive global catalog, sibling-store or seller-wide platform-administration authority unless explicitly assigned.

### 3.4 Store Manager

Day-to-day operational authority for a specific store.

Responsibilities:

- Manage listings and inventory within the assigned store.
- Process suborders and fulfillment exceptions.
- Approve returns, cancellations and refunds within delegated limits.
- Coordinate delivery, dispatch and stock corrections.
- Review staff activity.

Store Manager does not receive role-assignment authority beyond delegated staff operations, and does not receive financial settlement authority unless explicitly granted.

### 3.5 Store Staff

Restricted operational role for a specific store.

Responsibilities:

- View assigned store listings and inventory.
- Update permitted inventory quantities and order preparation states.
- View and fulfill assigned suborders.
- Capture delivery or return evidence as permitted.
- Create operational exceptions for manager review.

Store Staff cannot approve refunds or settlements, change store roles or alter privileged financial settings.

### 3.6 Delivery Partner

A fulfillment participant assigned to a specific delivery task or route.

Responsibilities:

- View only the minimum order/customer fields needed for accepted delivery tasks.
- Update accepted delivery events and proof of delivery.
- Report failed delivery or return-to-seller events.

Delivery Partner cannot browse other customer orders, access settlement data or change store inventory except for an explicitly authorized return/disposition workflow.

### 3.7 Customer Support

Platform or delegated support staff with limited, case-based access.

Responsibilities:

- Search customer or order records to answer approved support cases.
- View relevant suborder, payment state and refund status.
- Initiate or recommend refunds, returns or cancellations according to policy.
- Add case notes and escalate suspected fraud or unauthorized access.

Customer Support requires masked personal data by default and must not receive direct refunds, settlement reversal or unrestricted account administration unless separately granted.

### 3.8 Finance Administrator

A restricted platform role for financial operations.

Responsibilities:

- Reconcile payments, refunds, ledger entries and settlements.
- Initiate approved refunds or settlement workflows.
- Review reconciliation exceptions and unresolved allocations.
- Export approved financial reports.

Finance Administrator must not receive catalog, store operational or general platform administration rights. Financial writes require separation of duties and ADR-approved policy.

### 3.9 Platform Administrator

A restricted platform operations role for one or more non-financial domain areas.

Responsibilities:

- Moderate catalog and public listings.
- Operate account or marketplace support processes.
- Configure approved platform policy and content.
- Suspend users or memberships when authorized.
- Investigate abuse within delegated scope.

Platform Administrator must not receive unrestricted role assignment or super-admin capabilities, and must not receive financial posting authority unless a separate, narrower Finance role is assigned.

### 3.10 Super Administrator

A break-glass or governance role for the platform, with no automatic unrestricted access.

Responsibilities:

- Emergency administration when no lower-privilege mechanism is available.
- Approve or configure narrowly defined platform-wide security controls.
- Recover critical identities or roles under controlled procedure.
- Observe privileged action history and revoke compromised privileges.

Super Administrator access is separate from ordinary operations, time-limited, step-up protected and dual-person controlled where permitted. It must never bypass customer, seller or store ownership checks except through a documented, audited break-glass workflow.

## 4. Role hierarchy and relationships

Recommended hierarchy:

```text
Super Administrator
  └── governed platform-wide emergency authority
Platform Administrator
  ├── delegated catalog/support operations
  └── delegated account/suspension operations
Finance Administrator
  └── delegated finance/reconciliation authority
Customer Support
  └── case-scoped operational support

Seller Organization
  ├── Seller Owner
  ├── Seller Administrator
  └── Seller-level operational membership

Store Membership
  ├── Store Owner
  ├── Store Manager
  └── Store Staff

Farmer / Customer
  └── own customer account/order scope

Delivery Partner
  └── task/route-scoped fulfillment assignments
```

This is a capability hierarchy, not permission for a superior role to automatically inherit every lower role. For example:

- Store Manager must not inherit Store Owner role-assignment capability.
- Store Owner must not inherit sibling-store or seller-wide authority.
- Seller Owner must not inherit Store Owner, Store Manager or Store Staff authority.
- Seller Administrator must not inherit Seller Owner authority or implicit authority over every store.
- Seller-level and store-level grants are independent; holding one does not imply the other.
- Platform Administrator must not inherit Finance Administrator permissions.
- Super Administrator must not automatically inherit Finance, customer or store functions outside an approved, recorded break-glass procedure.

One person may hold multiple independent roles, for example Farmer/Customer plus Store Manager. Each authorization decision must evaluate the role and membership relevant to the target object. The identity must not receive privileges simply because it has one role in the system.

## 5. Permission matrix

Legend:

| Symbol | Meaning |
|---|---|
| O | Own-record only |
| S | One or more explicitly assigned stores |
| SL | Seller organization scope |
| P | Platform scope |
| C | Case-scoped, masked or limited |
| G | Global/marketplace governance scope |
| D | Delegated, amount/time/state constrained |
| — | Denied |

The matrix defines intended capabilities. It does not replace object-level authorization checks.

| Resource and action | Customer | Delivery Partner | Store Staff | Store Manager | Store Owner | Seller Member | Seller Administrator | Seller Owner | Customer Support | Finance Admin | Platform Admin | Super Admin |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Own profile view/update | O | O | O | O | O | O | O | O | O | O | O | O |
| Customer name | — | assigned task only | no by default; approved pickup workflow | suborder minimum if required | suborder minimum if required | — | — | — | C | — | — | emergency C |
| Customer phone number | — | assigned task only | — | — | — | — | — | — | C with step-up reveal | — | — | emergency C |
| Customer full delivery address | — | assigned task only | — | suborder fulfillment minimum | suborder fulfillment minimum | — | — | — | C with step-up reveal | — | — | emergency C |
| Account suspend/reinstate | — | — | — | — | — | — | — | — | — | — | D | D/dual |
| Public global product view | P | P | P | P | P | P | P | P | P | P | P | P |
| Global catalogue create/update/approve | — | — | — | — | — | — | — | — | C | — | D | emergency D |
| Global catalogue delete/cancel | — | — | — | — | — | — | — | — | — | — | D | emergency D |
| Seller listing view/create/update | — | — | S | S | S | SL | SL | SL | C | — | P | emergency P |
| Seller listing approve | — | — | — | D/S | D/S | — | — | — | C | — | D | D |
| Seller listing cancel/delete | — | — | — | S | S | SL | SL | SL | — | — | D | D |
| Inventory balance/movement view | — | — | S | S | S | SL | SL | SL | C | C | C | emergency C |
| Inventory movement create | — | — | D/S | S | S | SL | — | SL | — | — | — | emergency D |
| Inventory adjustment approve | — | — | — | D/S | D/S | D/SL | — | D/SL | — | — | — | D/dual |
| Inventory privileged correction | — | — | — | — | D/S | D/SL | — | D/SL | — | — | emergency D | emergency dual |
| Own order view/create | O | — | — | — | — | — | — | — | C | C | C | emergency C |
| Own order cancel | O if eligible | — | — | — | — | — | — | — | C/D | C | D | D |
| Suborder view/update/prepare | — | assigned | S | S | S | SL | SL | SL | C | C | C | emergency C |
| Suborder approve/ship/complete | — | delivery events only | — | S | S | SL | — | SL | — | — | — | emergency D |
| Suborder cancel/request | O if eligible | — | request | D/S | S | D/SL | — | D/SL | C/D | C | D | D |
| Delivery task view/update | — | assigned | — | S | S | SL | — | SL | C | — | C | emergency C |
| Return request/create | O | — | — | — | — | — | — | — | C | C | C | emergency C |
| Return review/approve/disposition | — | — | — | D/S | D/S | D/SL | — | D/SL | C/D | C | D | emergency D |
| Refund request create | O | — | — | D/S | D/S | D/SL | D/SL | D/SL | C/D | C | D | D |
| Refund review/recommend | — | — | — | D/S | D/S | D/SL | D/SL | D/SL | C/D | D/P | D | D |
| Refund approve | — | — | — | D/S | D/S | — | — | D/SL | — | D/P | — | dual |
| Refund execute provider operation | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Refund reconcile | — | — | — | — | — | — | — | — | — | P | — | emergency P |
| Refund override/reverse | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Ledger view | — | — | — | — | — | SL report only | SL report only | SL report only | C | P | C | emergency P |
| Ledger posting | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Ledger correction | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Ledger reversal | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Ledger reconcile | — | — | — | — | — | — | — | — | — | P | — | emergency P |
| Payment reconciliation | — | — | — | — | — | — | — | — | — | P | — | emergency P |
| Settlement view/report | — | — | — | — | D/S | SL | SL | SL | C | P | C | emergency P |
| Settlement initiate | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Settlement approve | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Settlement reconcile | — | — | — | — | — | — | — | — | — | P | — | emergency P |
| Settlement reversal | — | — | — | — | — | — | — | — | — | D/P | — | dual |
| Seller Owner appoint/revoke | — | — | — | — | — | — | — | D | — | — | — | dual |
| Seller Administrator appoint/revoke | — | — | — | — | — | — | D | D | — | — | — | dual |
| Seller Member assign/revoke | — | — | — | — | — | D/SL | D/SL | D/SL | — | — | — | dual |
| Store membership assign/revoke | — | — | — | D/S staff | D/S store | — | D/SL | D/SL | — | — | D/dual | dual |
| Platform role assign/revoke | — | — | — | — | — | — | — | — | — | — | — | dual |
| Account suspend/revoke | — | own only | — | — | own store members | own seller members | own seller members | own seller members | C | — | D/dual | dual |
| Audit log view | own | own task | own activity | S | S | SL | SL | SL | C | P/D | P/D | P |
| Audit log delete/alter | — | — | — | — | — | — | — | — | — | — | — | — |

For this architecture, deletion is exceptional: end-user, listing and account deletion must be policy-driven, retention-aware and usually represented as deactivation or tombstoning rather than physical deletion.

### 5.1 Granular permission catalogue

Permission identifiers are stable action names. Resource scope and conditions are evaluated separately and must not be encoded into role names.

| Permission identifier | Permitted action | Resource scope | Relevant conditions |
|---|---|---|---|
| `profile.view.self` | View the authenticated user's own profile | Own user | Active account |
| `profile.update.self` | Update the authenticated user's own profile | Own user | Active account; field-level consent and validation policy |
| `customer.profile.view.case` | View a customer's profile for an authorized support case | Customer + support case | Masked by default; case status and step-up policy |
| `customer.name.view.assigned` | View a customer's name for an assigned operational or delivery task | Customer + assigned suborder/task/store | Minimum necessary; active assignment or approved hand-off |
| `customer.phone.view.assigned` | View a customer's phone number for an assigned delivery task | Customer + assigned task | Minimum necessary; active task; no routine store/staff access |
| `customer.address.view.assigned` | View a customer's full delivery address for fulfillment | Customer + assigned suborder/task/store | Active store/suborder/task; no preparation-only or bulk access |
| `catalogue.view` | View global catalogue entities and categories | Platform catalogue scope or public catalogue scope | Public records require no membership; governed fields require platform authority |
| `catalogue.create` | Create a global catalogue entity or category | Platform catalogue scope | Platform catalogue governance approval |
| `catalogue.update` | Update a global catalogue entity or category | Platform catalogue scope | Platform catalogue governance approval |
| `catalogue.approve` | Approve global catalogue content | Platform catalogue scope | Segregation from material submitter where required |
| `catalogue.cancel` | Cancel or deactivate global catalogue content | Platform catalogue scope | Explicit moderation authority and retention rules |
| `catalogue.delete` | Delete global catalogue content | Platform catalogue scope | Exceptional; retention policy and independent approval |
| `store.listing.view` | View a store listing | One active store | Active store membership or explicit seller-wide grant |
| `store.listing.create` | Create a store listing | One store | Approved catalog/variant and store authority |
| `store.listing.update` | Update a store listing | One store | Active store/seller authority; snapshot constraints |
| `store.listing.approve` | Approve a store listing | One store or platform catalog scope | Segregation from material submitter where required |
| `store.listing.cancel` | Cancel or deactivate a store listing | One store | Active store/seller authority; historical snapshots unchanged |
| `store.listing.delete` | Delete a store listing record | One store or platform scope | Exceptional; retention policy and independent approval |
| `store.inventory.view` | View store inventory | One store | Active store or approved seller-wide grant |
| `store.inventory.movement.view` | View inventory movements | Inventory item + store | Active store or approved seller-wide grant |
| `store.inventory.movement.create` | Create an inventory receipt, reservation or adjustment movement | Inventory item + store | Reason, business reference, valid state and invariant |
| `store.inventory.adjustment.approve` | Approve a privileged inventory adjustment | Inventory item + store | Delegated limit and separation of duties |
| `store.inventory.correction.create` | Create or execute an approved inventory correction | Inventory item + store | Approval evidence and compensation/reconciliation policy |
| `order.suborder.view` | View a seller suborder | One suborder + store | Assigned store or authorized support/case scope |
| `order.suborder.update` | Change permitted preparation or fulfillment fields | One suborder + store | Active lifecycle state |
| `order.suborder.approve` | Approve or complete an eligible suborder state transition | One suborder + store | State machine and delegated authority |
| `order.suborder.cancel.request` | Request cancellation of a suborder | One suborder + store | Actor role, lifecycle state and delegated limit |
| `order.own.view` | View the authenticated customer's own parent and permitted order records | Own customer + own order | Ownership check |
| `order.own.create` | Create a parent customer order | Own customer | Active customer account and approved order policy |
| `order.own.cancel` | Cancel the authenticated customer's own eligible order | Own customer + parent order | Eligible state and ownership |
| `delivery.task.view` | View an assigned delivery task and minimum delivery fields | Assigned task + suborder | Active assignment |
| `delivery.task.update` | Update an assigned delivery event | Assigned task + suborder | Assignment, task state and proof requirements |
| `return.request.create` | Create a customer or authorized support return request | Own customer or support case | Eligible order/line and return policy |
| `return.review` | Review and recommend a return | One suborder/store or case | Return policy and case scope |
| `return.approve` | Approve a return | One suborder/store | Delegated authority and segregation where required |
| `return.disposition.execute` | Record an approved inventory disposition | Return item + store | Approved outcome and movement reconciliation |
| `refund.request.create` | Request a refund | Own customer, suborder/store or support case | Original payment allocation and eligibility |
| `refund.review` | Review or recommend a refund | Refund + suborder/store/case | Amount, state and reason evidence |
| `refund.approve` | Approve an eligible refund | Refund + suborder/store/payment | Approval limit, case and separation of duties |
| `refund.execute` | Execute an approved refund with the payment provider | Refund + payment attempt | Signed approval evidence and idempotency |
| `refund.reconcile` | Match provider refund events and ledger outcomes | Refund + payment allocation | Reconciliation state and provider evidence |
| `refund.override` | Override a refund policy or limit | Refund + financial scope | Step-up and dual approval |
| `refund.reverse` | Reverse or cancel an executed refund | Refund + financial scope | Step-up, dual approval and reversibility policy |
| `finance.ledger.view` | View ledger journals and entries | Ledger scope, including seller/store where permitted | Read-only scope and masked financial view |
| `finance.ledger.post` | Post an authorized journal | Ledger account + journal | Approved source, balanced journal and state |
| `finance.ledger.correct` | Create a controlled ledger correction | Ledger account + journal | Reason, independent approval and trace |
| `finance.ledger.reverse` | Reverse a ledger journal | Original journal | Independent approval and no direct mutation |
| `finance.ledger.reconcile` | Match ledger journals, entries and source transactions | Ledger and reconciliation scope | Independently authorized reconciler; no posting/correction/reversal self-approval |
| `finance.payment.reconcile` | Reconcile payment attempts, events and allocations | Payment scope | Provider truth, idempotency and exception policy |
| `finance.settlement.view` | View a settlement or payout report | Seller/store/settlement scope | Active membership or finance authority |
| `finance.settlement.initiate` | Initiate a settlement run or payout workflow | Seller/store/settlement scope | Approved eligibility and financial evidence |
| `finance.settlement.approve` | Approve a settlement or payout | Seller/store/settlement scope | Independent approver and dual control |
| `finance.settlement.reconcile` | Reconcile settlement provider outcomes | Settlement scope | Reconciliation evidence and exception policy |
| `finance.settlement.reverse` | Reverse or correct an executed settlement | Settlement scope | Independent approval and trace |
| `seller.owner.appoint` | Appoint a Seller Owner | Seller organization | Existing Seller Owner or approved platform onboarding governance; independent approval |
| `seller.owner.revoke` | Revoke a Seller Owner | Seller organization | Existing Seller Owner or approved governance/platform process |
| `seller.administrator.appoint` | Appoint a Seller Administrator | Seller organization | Seller Owner or explicitly delegated seller governance authority |
| `seller.administrator.revoke` | Revoke a Seller Administrator | Seller organization | Seller Owner or delegated revoker with seller scope |
| `seller.member.assign` | Assign an operational Seller Member | Seller organization | Seller Owner or explicitly delegated Seller Administrator |
| `seller.member.revoke` | Revoke an operational Seller Member | Seller organization | Seller Owner or explicitly delegated Seller Administrator |
| `store.membership.assign` | Assign a Store Owner, Manager or Staff membership | One store | Store Owner, active seller grant or approved delegation |
| `store.membership.revoke` | Revoke a Store Owner, Manager or Staff membership | One store | Store Owner, active seller grant or approved delegation |
| `store.owner.appoint` | Appoint a Store Owner | One store | Seller Owner or explicitly delegated Seller Administrator under seller/store governance |
| `store.owner.revoke` | Revoke a Store Owner | One store | Seller Owner or explicitly delegated Seller Administrator; final-owner governance rules |
| `platform.role.assign` | Assign a platform role | Platform scope | Only a specifically delegated role-administration authority, MFA, step-up and dual approval; not ordinary Platform Administrator status |
| `platform.role.revoke` | Revoke a platform role | Platform scope | Only a specifically delegated role-administration authority and dual approval |
| `platform.account.suspend` | Suspend or reinstate an account | Platform or limited case scope | Documented authority, reason and review |
| `audit.view` | View permitted audit history | Own task, store, seller or platform scope | Least-privilege read and redaction |
| `audit.export` | Export audit history | Approved audit scope | Explicit export approval and restricted destination |

The permission identifiers are domain policy names, not backend SQL or database migration definitions. Each permission must be enforced at a protected API operation and at object level.

## 6. Seller-level versus store-level permissions

Seller-level permissions apply to the seller organization and approved seller-wide objects:

- Seller onboarding and identity.
- Seller-wide store management.
- Seller-wide listing policy and reporting.
- Seller-level financial views and settlements.
- Seller membership and delegated authority.
- Cross-store aggregate operational views.

Seller-level permission is not synonymous with permission to mutate every store. A seller-level grant must still identify:

- Seller membership state.
- Seller-level permission.
- Store target, if the operation affects a store.
- Store membership or an explicit seller-wide delegated grant for that store.

Store-level permissions apply only to a particular store:

- Listing and inventory management.
- Suborder preparation and fulfillment.
- Store-specific returns and delivery exceptions.
- Store staff assignments.
- Store-specific reports.

The system must not infer authority from a seller's name, customer order containing one seller suborder or a global product. It must resolve the target store and membership for every store operation.

Seller and store membership are both required for the following distinction:

- Seller Owner and Seller Administrator operate through seller organization grants.
- Store Owner, Store Manager and Store Staff operate through store membership grants.
- A Seller Owner is not a Store Owner unless separately appointed to that store.
- A Store Owner is not authorized for sibling stores under the same seller unless separately granted a membership or an explicitly approved seller-wide permission.
- A Seller Administrator may manage seller governance but must not gain implicit access to inventory or suborders merely by holding that seller role.

Pending ADR-014 requires an approved seller/store membership and authority model. This document recommends the explicit hybrid: seller organization membership plus independent store memberships, with Store Owner and Store Manager grants scoped to each store.

## 7. Cross-store and cross-seller restrictions

The following restrictions are mandatory:

1. A Store Staff or Store Manager may access only explicitly assigned stores.
2. A Store Owner may access only stores for which they hold an active Store Owner membership.
3. A user may access sibling stores under the same seller only if a seller-level or explicit store-level grant permits it.
4. Seller-level reporting must not expose line-level private data from a sibling store unless policy defines and enforces that scope.
5. Cross-seller access is denied unless the target is legitimately a platform-wide or customer-facing public record.
6. Seller A must not read or mutate Seller B's:
   - listings or inventory;
   - suborders or snapshots;
   - returns or refunds;
   - payment allocations or settlement data;
   - memberships or store settings;
   - customer personal data beyond the minimum delivery context approved for fulfillment.
7. A parent order spanning stores must not grant store-level access to the whole order. A store may receive only its suborder, permitted line subset and necessary address/delivery fields.
8. Customer-support access must use a support case relation or equivalent case-scoped grant.
9. Platform roles do not bypass resource scope unless the action is a specific, audited platform moderation or break-glass action.

Required test classes are sibling-store, same-seller-store and unrelated-seller. Direct API calls, indirect identifier manipulation and bulk endpoints must all be tested.

## 8. Farmer account and personal-data access

The customer owns and controls its own account within the limits of the service and applicable law. Permitted use of customer personal data must be purpose-limited.

| Data | Customer | Store Staff | Store Manager | Store Owner | Delivery Partner | Seller Owner/Admin | Support | Finance/Platform |
|---|---|---|---|---|---|---|---|---|
| Customer name | own | No, unless needed to identify a named assigned pickup/hand-off state | Suborder minimum where operationally necessary | Suborder minimum where operationally necessary | Assigned task only | No, unless approved seller support or store delivery minimum | Masked/case | Masked/authorized |
| Mobile number | own | No | No | No | Assigned task only | No | Masked/case; reveal only with approved step-up | No except authorized investigation |
| Full delivery address | own | No; no address for preparation-only work | Suborder delivery minimum, only when fulfillment requires it | Suborder delivery minimum, only when fulfillment requires it | Assigned task only | Store/assignment minimum only; no bulk visibility | Masked/case; reveal only when case requires and policy permits | No except authorized investigation |
| Order history | own | Assigned suborder and permitted lines only | Assigned suborder and permitted lines only | Assigned suborder and permitted lines only | Assigned task only | Seller suborders for which membership/grant is explicit | Active case only | Authorized report/investigation only |
| Payment instrument data | own via provider interface | No | No | No | No | No | No/raw secrets prohibited | Token/provider reference only |
| Reviews/ratings | own create/update/delete | No | Moderation only if explicitly granted | Moderation only if explicitly granted | No | Store/seller response within policy | Moderation | Platform moderation |

Minimum-necessary access is role, task and data-field specific:

- Store Staff receives customer name only if an assigned operational workflow requires it. It should not receive mobile number or full address for ordinary preparation unless that field is explicitly required and scoped.
- Store Manager and Store Owner receive full delivery address only for fulfillment of their store's suborder, not for listings, inventory or financial work unrelated to that suborder.
- Delivery Partner receives name, masked or verified phone information and delivery address only for an accepted active assigned task. Access revokes automatically on completion, cancellation, reassignment, timeout or expiry of the assignment.
- Seller Owner, Seller Administrator and Seller-level operational members do not receive customer PII merely because they hold a seller-level role.
- Customer Support sees masked customer fields by default and must use a support case and approved reveal process for additional fields.
- Finance and Platform roles receive PII only for an authorized reconciliation, investigation or moderation purpose; finance reporting should prefer pseudonymized or tokenized references.

### 8.1 Own-profile permissions

Every authenticated user type may view and update only permitted fields in their own user/profile record:

| Authenticated type | Own profile view/update | Restrictions |
|---|---|---|
| Farmer / Customer | `profile.view.self` / `profile.update.self` | Own account only; sensitive delivery or identity fields follow validation and consent |
| Delivery Partner | `profile.view.self` / `profile.update.self` | Own identity, availability and payout/onboarding fields; no customer data through profile permission |
| Store Staff | `profile.view.self` / `profile.update.self` | Own account and permitted work profile fields; no store settings or other members |
| Store Manager | `profile.view.self` / `profile.update.self` | Own account and permitted work profile fields; store settings require separate grant |
| Store Owner | `profile.view.self` / `profile.update.self` | Own account and permitted work profile fields; seller/store governance requires separate grant |
| Seller Member | `profile.view.self` / `profile.update.self` | Own account and permitted organization profile fields; no unbounded seller administration |
| Seller Administrator | `profile.view.self` / `profile.update.self` | Own account plus seller profile fields only under seller governance permission |
| Seller Owner | `profile.view.self` / `profile.update.self` | Own account plus seller organization fields under seller governance permission |
| Customer Support | `profile.view.self` / `profile.update.self` | Own internal account and permitted contact/security fields; customer profiles require case permissions |
| Finance Administrator | `profile.view.self` / `profile.update.self` | Own internal account and permitted work/security fields |
| Platform Administrator | `profile.view.self` / `profile.update.self` | Own internal account and permitted work/security fields |
| Super Administrator | `profile.view.self` / `profile.update.self` | Own identity and emergency elevation profile fields; elevation uses separate grant |

Raw payment instrument information must never be stored or exposed beyond approved provider interfaces. Personal data in logs must be minimized and redacted.

Customer Support may view masked data for active cases and reveal additional fields only under an approved step-up/case process. Platform and emergency access must not become routine customer-data access.

## 9. Product catalogue and seller listing permissions

Global products, categories and canonical variants are platform-governed. Seller listing records represent a seller offer for a global product or approved variant.

- Platform Administrators may moderate global catalog under a defined approval policy.
- Seller users may create, update and deactivate listings only for an approved store, seller and variant/listing relation.
- Store Staff, Manager and Owner authority depends on store membership.
- Listing fields copied into order snapshots must remain immutable once the order is created.
- Listing deletion or cancellation must not rewrite historical orders or listing snapshots.
- Listing approval or moderation must be separated from the same person creating or materially changing the listing where policy requires.
- No listing authority is inferred from inventory ownership or customer order history.

Variant and listing authority remains unresolved under ADR-015 until approved.

## 10. Inventory and stock-management permissions

Inventory authority is scoped to `seller + store + listing + inventory item/location`.

Permitted roles:

- Store Staff: view and perform only delegated quantity movements.
- Store Manager: view, receive, transfer or adjust inventory within store policy.
- Store Owner: view and authorize store inventory corrections under policy.
- Seller-level inventory role: aggregate view and approved seller-wide operations.
- Finance or Platform role: read reconciliation data only, unless explicitly granted an inventory exception workflow.

Privilege-sensitive adjustments require:

- Explicit reason and business reference.
- Actor identity and time.
- Before/after or delta values.
- Idempotency protection.
- Additional approval for large, repeated or irreversible corrections.
- Immutable or append-only movement history.
- Compensation/reconciliation, not silent overwriting.

Inventory movement and balance authority must follow the approved model in ADR-017. No role may bypass reservations or stock invariants.

## 11. Order, refund, return and delivery permissions

### 11.1 Orders

- Customer: create an order and cancel only its own eligible order under the approved state machine.
- Store: manage only its seller suborders and associated permitted lines.
- Platform Support: view or initiate a cancellation/refund workflow within a case and policy.
- Platform Administrator: moderate only under documented exception policy.

Cross-seller parent order access is denied unless the user has the customer relationship or an explicit support/platform purpose.

### 11.2 Refunds

Refund authority is separated into independent stages and is distinct from order cancellation and inventory disposition.

| Stage | Permitted roles | Scope and control |
|---|---|---|
| Request refund | Customer for own eligible order; Seller Administrator/Owner or store roles within delegated limit; Customer Support within a case | `refund.request.create`; original payment, order/line and return/refund policy required |
| Review/recommend | Store Manager/Owner, Seller Administrator/Owner, Customer Support, or Finance Administrator | `refund.review`; recommendation is not approval or provider execution |
| Approve | Delegated Store Manager/Owner or Seller Owner/authorized finance approver | `refund.approve`; amount/state limit and separation from requester/reviewer required |
| Execute provider refund | Finance Administrator or a documented provider-operation service | `refund.execute`; only an approved refund and idempotency evidence may execute |
| Reconcile refund | Finance Administrator or controlled reconciliation process | `refund.reconcile`; provider event, ledger and allocation evidence required |
| Override/reverse | Independently authorized Finance Administrator or Super Administrator under break-glass | `refund.override` / `refund.reverse`; step-up and dual approval |

- Store Manager/Owner may request or review refunds only within delegated limits for active store scope.
- Customer Support may request/review/recommend, but must not approve or execute provider refunds unless separately and narrowly authorized.
- Seller Administrator may request or review seller-level refund cases only if delegated; Seller Owner may approve within approved seller/finance policy.
- Finance Administrator may approve, execute and reconcile only under the approved financial role and delegated limits.
- Finance Administrator must not approve its own execution or reconcile a refund it executed.
- Platform Administrator has no refund authority by default.
- Refund override, high-value refund or cross-seller refund requires dual approval and remains subject to ADR-007, ADR-008 and ADR-018.

### 11.3 Returns

A return is a distinct resource with item dispositions and financial and inventory consequences.

- Customer may create a request for own eligible items.
- Store roles may review and approve/dispose only within the target store.
- Support may review a case and initiate policy-approved action.
- Restocking is never automatic and requires an approved disposition policy.
- Return approval, refund processing and inventory disposition may require separate actors and approvals.

### 11.4 Delivery

Delivery Partner access is task-scoped. It includes only active assigned suborders and minimum customer/delivery fields. Delivery state updates must identify the partner, assignment and task.

An assignment's PII scope expires on completion, cancellation, reassignment, timeout or explicit expiry. Reassignment must revoke the previous partner's PII and task-update access before or at the same authoritative transition. A completed or cancelled task must not permit later browsing or mutation. Delivery Partner cannot update arbitrary suborder commercial fields or create financial actions.

## 12. Payment, settlement and financial permissions

Financial permission must follow the approved money-flow and ledger models in ADR-005 to ADR-008 and ADR-018.

| Financial permission | Permitted roles | Scope and control |
|---|---|---|
| Ledger view | Finance Administrator; limited Seller/Store reporting role; Support with case scope | `finance.ledger.view`; read-only and masked where appropriate |
| Ledger posting | Finance Administrator or controlled posting service | `finance.ledger.post`; approved source/evidence; not a general ledger update |
| Ledger correction | Independently authorized Finance Administrator | `finance.ledger.correct`; no direct mutation; reason, trace and approval |
| Ledger reversal | Independently authorized Finance Administrator | `finance.ledger.reverse`; separate from poster/corrector; reverse journal |
| Ledger reconciliation | Independently authorized Finance Administrator or controlled reconciliation process | `finance.ledger.reconcile`; can compare and classify exceptions, but cannot post, correct or reverse the reconciled item unless separately granted and approved |
| Payment reconciliation | Finance Administrator or controlled reconciliation process | `finance.payment.reconcile`; provider truth and local allocations |
| Settlement view/report | Store Owner/Seller/Finance; Customer for own only; Support case scoped | `finance.settlement.view` |
| Settlement initiation | Finance Administrator or authorized settlement service | `finance.settlement.initiate`; eligibility and approval evidence |
| Settlement approval | Independent authorized Finance/Settlement Approver | `finance.settlement.approve`; no initiation/approval self-approval |
| Settlement reconciliation | Finance Administrator or reconciliation process | `finance.settlement.reconcile`; provider/payout truth |
| Settlement reversal | Independent authorized Finance Administrator/Super Administrator under controlled break-glass | `finance.settlement.reverse`; dual approval and trace |

Permitted responsibilities:

- Customer: view own payment, refund and settlement-related history.
- Store Owner/Manager/Seller: view their own settlement status and raise disputes; no ledger or settlement write authority by default.
- Customer Support: view case-scoped transaction status and masked references.
- Finance Administrator: reconcile and perform assigned posting, correction, reversal and settlement workflows according to separation-of-duties policy.
- Platform Administrator: no financial write authority unless separately assigned to a documented, narrower role.
- Super Administrator: no financial action without emergency/dual-control policy.

Required separation of duties:

1. No one person should both request, approve and execute the same refund.
2. Refund approval and provider execution must be separate by default.
3. No one person should both originate and approve a refund override or settlement reversal.
4. Ledger posting, correction, reversal and reconciliation must be separable where practical and enforced where policy requires.
5. Settlement initiation and settlement approval must be separate.
6. Settlement reconciliation must not be the same person as settlement approval for a pending exception where policy requires independence.
7. Refund allocation must not be changed outside the approved fee/tax/refund policy.
8. Settlement initiation and reconciliation must have separable responsibilities.
9. Ledger corrections and reversals must reference the original journal and preserve the trace, rather than directly rewriting it.
10. Any privileged financial write must have durable audit evidence and step-up/dual approval.

High-value thresholds and delegated limits remain unresolved; no default threshold should be inferred.

## 13. Admin and super-admin restrictions

Platform Administrator restrictions:

- No self-elevation.
- No unrestricted access to all customer personal data.
- Ordinary Platform Administrator status does not include platform role assignment or revocation.
- Platform role assignment requires a specifically delegated role-administration authority, separate from ordinary catalog/support operations, and requires MFA, step-up and dual approval.
- A Platform Administrator may use a role-administration grant only when that narrower grant is explicitly issued and audited; ordinary Platform Administrator duties must not imply it.
- No direct provider credential access or settlement control.
- No listing, inventory or order mutation outside a documented moderation/support workflow.
- Explicit scope and case IDs for support actions.

Super Administrator restrictions:

- No standing production account without approved break-glass or named governance need.
- MFA and strong step-up authentication for every privileged session.
- Short-lived elevation, not permanent general account elevation.
- Dual approval for role/permission changes and financial, irreversible or break-glass actions where the approved ADR requires it.
- Read-only monitoring of sensitive customer data whenever possible.
- Emergency access must generate a high-severity alert and an immediate post-action review.
- Audit events must not be mutable or deletable by Super Administrator.
- Super Administrator must not be exempt from object-level ownership checks unless the documented break-glass procedure explicitly defines a narrowly scoped, audited exception.

## 14. MFA, step-up authentication and two-person approval

Authentication strength requirements:

| Operation | MFA | Step-up | Two-person approval |
|---|---:|---:|---:|
| Normal customer or staff login | Where account risk/policy requires | No | No |
| Store role/restricted store settings change | Yes | Yes | Recommended/where store policy requires |
| Seller membership/role change | Yes | Yes | Recommended/where seller policy requires |
| Platform role assignment | Yes | Yes | Yes |
| Super-admin elevation | Yes/strong factor | Yes | Yes |
| Refund request/review within delegated limit | Risk-based | Risk-based | No unless policy requires |
| Refund approval | Yes for high-risk or outside delegated limit | Yes | Independent approval remains mandatory; no approver/executor exception |
| Refund provider execution | Yes | Yes | Mandatory independent approver/ executor separation; no low-risk self-execution exception |
| Refund reconciliation | Risk-based | Risk-based | No unless policy detects an exception requiring override |
| Refund override/reverse | Yes | Yes | Yes |
| Ledger posting | Yes for privileged posting | Yes | Independent where policy requires; reconciler cannot self-post/correct |
| Ledger correction/reversal | Yes | Yes | Yes |
| Payment reconciliation exception | Risk-based | Risk-based | Policy-based |
| Settlement initiation | Yes | Yes | Policy-based separation |
| Settlement approval | Yes | Yes | Yes |
| Settlement reconciliation | Risk-based | Risk-based | Policy-based |
| Settlement reversal | Yes | Yes | Yes |
| Inventory privileged large/exception adjustment | Yes | Yes | Policy-based |
| Account suspension | Risk-based | Yes for platform/super | Policy-based |
| Permanent audit/config deletion | Yes | Yes | Yes; but normal design should deny deletion |

The final MFA factors, exception paths and threshold values require security approval. The architecture does not waive step-up or dual control because the action is possible only from an internal/admin interface.

## 15. Audit logging and privileged-action history

Minimum audit fields:

- Event identifier and timestamp.
- Actor user, platform role(s), membership(s) and session identifier.
- Authentication strength and step-up/approval evidence.
- Target resource type and identifier.
- Seller/store/customer scope.
- Action and permission required.
- Allow or deny decision and reason code.
- Before/after state or immutable change reference where appropriate.
- Correlation, case and business reference.
- Approver identities and approval timestamps.
- Client/environment context as permitted.
- Redacted or pseudonymized personal data.

Immutable or append-only audit history is required for:

- Role and membership changes.
- Membership revocation and account suspension.
- Store, catalog and listing moderation decisions.
- Inventory privileged adjustments.
- Order cancellation, refund, return disposition and delivery exception overrides.
- Ledger/settlement corrections and reversals.
- Platform and super-administrator elevation and break-glass use.
- Support access to protected customer records.

Audit records must be unavailable for normal delete/update operations and protected from unauthorized export. Sensitive fields must be redacted from logs and telemetry.

### 15.1 Durable audit and outbox behavior

Sensitive operations must retain audit evidence in a durable, append-only or immutably equivalent store. The preferred implementation pattern is a transactional audit/outbox record created in the same database transaction or compensating business workflow as the protected state change.

- A sensitive state change must not commit without an associated durable audit/outbox record, or must enter an explicit compensating/reconciliation state that prevents false success.
- External log aggregation or SIEM availability must not be a synchronous prerequisite for the protected operation unless a separately approved policy requires fail-open or fail-closed handling.
- A local or internal durable audit record may be created and later forwarded through an outbox or replay process.
- Outbox forwarding failures must be observable and retryable. They must not silently discard or rewrite the source audit record.
- On recovery, replay must be idempotent and preserve the original event identifier, actor, target, scope, decision and approval evidence.
- Audit delivery to an external logging service may be asynchronous. Audit durability and recovery are platform requirements, not claims of synchronous external availability.
- Monitoring must detect missing audit sequences, failed outbox publication and privileged action records that cannot be reconciled.
- Normal application operations must not be able to delete or alter audit/outbox records; retention disposal requires a separate approved administrative process.

## 16. Role assignment, revocation and account suspension

### Assignment

| Grant or membership | Appointing authority | Revocation authority | Required controls |
|---|---|---|---|
| Seller Owner | First appointment through approved seller onboarding; later appointments by existing Seller Owner or approved platform onboarding governance | Existing Seller Owner or approved governance/platform process | Identity/ownership evidence, MFA and dual/independent approval where seller policy requires |
| Seller Administrator | Seller Owner or an explicitly delegated Seller Administrator appointing a new Administrator | Seller Owner or explicit delegated revoker | Seller scope; MFA/step-up where risk requires; Seller Administrator cannot appoint/revoke a Seller Owner |
| Seller Member | Seller Owner or Seller Administrator with delegated operational-membership authority | Seller Owner or explicit delegated revoker | Seller scope and active status; no store or financial role inference |
| Store Owner | Seller Owner or approved Seller Administrator under explicit delegation; may also be assigned through the approved onboarding workflow | Seller Owner or delegated Seller Administrator; Store Owner may relinquish only own membership and may not revoke itself from the final accountable owner role without governance policy | Store scope, seller relation, MFA and delegation evidence |
| Store Manager | Store Owner or a Seller Owner/Seller Administrator acting under explicit store-delegation authority | Store Owner or explicit seller/store delegation authority | One store only; no sibling-store inference |
| Store Staff | Store Owner or Store Manager, if delegated, or authorized Seller Administrator/Owner | Same appointing authority or higher Store/Seller authority | One store only; explicit role scope |
| Platform role | Only a specifically delegated role-administration authority under an approved governance process; ordinary Platform Administrator status is insufficient | Same role-administration authority or higher governance approval | MFA, step-up and dual approval; Super Administrator may not self-assign |
| Super Administrator | Two-person approved governance process; no ordinary administrator may self-appoint | Governance approver/Super role revocation process | Time-limited elevation, MFA, step-up and break-glass evidence |

Assignment requires an authenticated actor with an explicit assignment permission. Every assignment stores grant scope, role, actor, time and expiry or review date. Temporary grants should expire.

No Seller Owner appointment may be represented by:

- a store membership;
- an existing Customer/Delivery/Support role; or
- a Store Owner role by itself.

No Store Owner appointment may confer Seller Owner authority or sibling-store authority.

### Revocation

- Revocation requires explicit revoke permission for the membership or role.
- A user with no active membership must lose access to the seller/store resources promptly.
- Revocation must invalidate or re-check short-lived session grants and force resource authorization on each request.
- Revoked membership must not authorize API calls, queued workflows or background actions.
- If a session cannot be terminated immediately, the authorization service must deny by membership and role status for each protected operation.

### Suspension

- Account suspension must block authentication and protected operations according to the approved suspension state.
- Seller/store suspension must block affected operational actions without silently deleting data.
- Support and admin processes must record the reason and review/appeal workflow.
- A suspension of a member may not erase the audit trail or existing financial obligations.

## 17. API authorization requirements and object-level access checks

Every protected request must perform, in order:

1. Authenticate the principal and validate session status.
2. Resolve active platform roles.
3. Resolve active seller/store memberships relevant to the target.
4. Verify the atomic permission.
5. Verify resource ownership and scope.
6. Verify target state and operation policy.
7. Require step-up or approval evidence when required.
8. Execute the operation or a compensation-safe workflow.
9. Produce an audit event for sensitive decisions.

Object-level checks are mandatory for at least:

- customer profile, address and order;
- seller and store membership;
- store listing and inventory item;
- inventory movement;
- seller suborder and order line;
- parent order and suborder relation;
- return, refund and payment allocation;
- settlement and ledger journal;
- role grant and audit record;
- support case and delivery task.

Bulk APIs must validate each item or require a centrally authorized batch scope. It is insufficient to authorize only the route or list endpoint.

Recommended server-side policy inputs:

```text
subject: authenticated user
platformRoles: active grants
sellerMemberships: active seller + role + scope
storeMemberships: active store + role + scope
action: atomic permission
resource: type + id + seller/store/customer/financial scope
state: target lifecycle state
authenticationStrength: session/step-up result
approvalEvidence: approved action references
```

The authorization decision must deny by default when membership or resource scope is missing, expired or ambiguous.

### 17.1 Queued and background-operation authorization

A queued or background operation must not retain and reuse the authorization decision from enqueue time. Immediately before execution, the worker or workflow engine must recheck:

- actor account status and authentication/authorization identity;
- active platform roles;
- active seller and store memberships;
- resource ownership and store/seller/customer scope;
- current task assignment and assignment status;
- target record lifecycle state;
- required approval and step-up evidence, including expiry;
- idempotency and replay state.

Completion, cancellation, reassignment, timeout or expiry of a task or grant must prevent stale queued work from accessing or mutating the resource. Revocation, suspension or membership expiry must fail the job closed or route it to an authorized compensation/reconciliation workflow. The enqueue service must preserve enough resource and actor references for reauthorization but must not assume that a reference or prior approval remains valid.

## 18. Abuse, fraud and unauthorized-access scenarios

The architecture must defend against and respond to:

| Scenario | Required control |
|---|---|
| Staff reused a former membership | Membership status checked on every request; revoked token/session grants re-evaluated |
| Store Staff changes URL/resource ID | Resource/store object checks deny sibling-store and unrelated-store access |
| Seller user enumerates another seller's data | API route and object authorization deny; no existence information in error responses |
| Customer changes another customer's order ID | Ownership check against customer identity |
| Delivery partner opens arbitrary order details | Task assignment and delivery scope check |
| Support employee exports entire customer base | Case-scoped bulk access, masking, export approval and rate limits |
| Admin role assigned to an unrelated person | Dual approval, workflow evidence and alert |
| Compromised Super Administrator account | Time-limited elevation, MFA, alerts, revocation and emergency review |
| Fraudulent refund or repeated refund attempt | Idempotency, amount limits, case links, separation of duties and fraud monitoring |
| Inventory adjustment to conceal theft | Append-only movements, reason, approver, reconciliation and monitoring |
| Listing manipulation across stores | Store/listing relation, seller scope and moderation policy |
| Privilege escalation through stale cache/session | Session revocation, short-lived elevation and server-side status re-check |
| Bypass by direct API, webhook or mobile client | Same backend authorization policy and signed/idempotent provider workflows |
| Bulk access using list/filter endpoint | Per-resource authorization or aggregate policy with audit |
| Sensitive data exposed in logs or error messages | Redaction, generic errors and access-controlled audit storage |

Provider webhooks are machine-to-machine trust events, not human role assignments. For every webhook:

- verify the provider signature or authenticated transport evidence;
- validate provider event identity and the expected provider/account context;
- validate timestamp/age and replay-window rules;
- deduplicate by provider event identifier and preserve the original event record;
- use idempotency keys or equivalent state transitions for retry and duplicate handling;
- reject unknown providers, invalid signatures and mismatched event/account context without applying ordinary human RBAC;
- perform domain object and financial-allocation checks after authentic provider-event acceptance.

Rate limiting and anomaly detection must complement—not replace—authorization.

## 19. Acceptance criteria

The role and permission architecture is accepted for the next phase only when:

1. Seller/store/customer identities and role/membership semantics are approved or explicitly recorded as unresolved.
   - Seller Owner, Seller Administrator and operational Seller Member appointment/revocation authorities must be traceable.
2. The stable atomic permission catalogue is implemented or traced to every listed resource and action.
3. Backend authorization is centralized or consistently applied across every API module.
4. Frontend role checks are documented as presentation-only.
5. Cross-seller and all cross-store cases are denied with generic responses.
6. Membership revocation is effective for live sessions and asynchronous operations.
   - Queued jobs recheck authorization immediately before execution.
7. Personal-data access is masked, case-scoped or task-scoped according to role and minimum necessary fields.
   - Store Staff has no phone or delivery-address access by default.
8. Own-profile permissions work independently for every authenticated role and do not expose other users.
9. Refund request, review, approve, execute, reconcile and override/reverse are independent; Finance or controlled-process reconciliation is separate from masked Support status view.
10. Ledger posting, correction, reversal and reconciliation are separate and enforced; settlement initiation, approval and reconciliation are separate.
11. Financially sensitive operations require the approved MFA, step-up and dual-control policy.
   - No approver may execute their own refund until a formally approved ADR defines and controls an exception.
12. Super Administrator access is non-standing, strongly authenticated and audited.
   - Ordinary Platform Administrator status does not include platform-role assignment.
13. Sensitive actions produce durable append-only or equivalent audit/outbox evidence in the same protected business workflow.
14. Audit forwarding failure does not imply lost source audit evidence and is observable/replayable.
15. Audit logs preserve actor, scope, target, decision, reason and approval evidence while redacting personal data.
16. Bulk and indirect-object endpoints enforce object-level authorization.
   - Delivery task PII expires on completion, cancellation, reassignment, timeout or expiry.
   - Provider webhooks are authenticated by provider signature/event identity and idempotency, not ordinary human RBAC.
17. No role is able to delete immutable order, settlement or audit history outside explicitly approved retention/deletion policy.
18. Security test evidence is retained and reviewed, and unresolved ADRs remain pending.

## 20. Security test cases

### 20.1 Authentication and role

1. Anonymous request to every protected endpoint: deny.
2. Valid customer token to seller, store or admin endpoint: deny.
3. Valid seller/store token to a role outside its membership: deny.
4. Expired, suspended or revoked account token: deny.
5. Revoked store membership while the same web/mobile session remains active: deny for store operations.
6. Valid seller token used against a store not related to that seller: deny.
7. User with multiple roles uses an unrelated role: deny unless target permission is independently granted.
8. Every authenticated role can view/update only its own permitted profile fields: pass.
9. Customer attempts to view or update another customer's profile: deny.
10. Ordinary Platform Administrator attempts platform role assignment without a separate role-administration grant: deny.
11. Specifically delegated role-administrator lacks MFA, step-up or dual approval: deny.
12. Seller Administrator attempts to appoint or revoke a Seller Owner: deny.
13. Seller Administrator appoints a Seller Administrator or operational Seller Member without explicit delegation: deny.
14. Seller Member attempts to appoint or revoke a Seller Owner or Seller Administrator: deny.
15. Store Manager attempts to appoint or revoke a Seller Owner: deny.
16. Seller Administrator without explicit delegation attempts to assign or revoke a Store Owner: deny.
17. Store Manager attempts to assign or revoke a Store Owner: deny.

### 20.2 Object and scope isolation

18. Store Staff accesses sibling store listing: deny.
19. Store Manager mutates inventory in a same-seller sibling store: deny unless explicit scope exists.
20. Store Owner accesses unrelated seller suborder: deny.
21. Seller A reads/refunds/settles Seller B suborder: deny.
22. One parent order contains two stores; each store reads/mutates only its suborder and permitted lines: pass.
23. Direct API call uses another store's inventory, listing or membership ID: deny.
24. Bulk order/listing/inventory endpoint filters by unauthorized scope: no unauthorized rows or writes.
25. Customer requests another customer's profile, address or order: deny.
26. Delivery Partner requests unassigned or completed-outside-task order: deny.
27. Customer Support searches without a case: deny or apply the approved general-search policy.
28. Store Staff requests customer phone number or full address for preparation-only work: deny.
29. Store Staff requests customer name without an authorized hand-off/operation: deny.
30. Store Manager requests customer phone number outside fulfillment need: deny.
31. Delivery Partner requests customer address after task completion, cancellation, reassignment, timeout or expiry: deny.
32. Seller Member attempts Seller Owner or Seller Administrator action: deny.
33. Seller Administrator views seller-wide aggregate reports that contain only permitted seller data: pass.
34. Seller Administrator attempts to view a sibling store's suborder without store/seller-wide store permission: deny.

### 20.3 Catalog, inventory and fulfillment

35. Store Staff attempts global-catalogue approval or deletion: deny.
36. Store role creates listing for another store/seller: deny.
37. Listing update changes a historical order snapshot: deny.
38. Store role cancels a listing outside active store authority: deny.
39. Store role creates inventory movement with an invalid or out-of-store inventory ID: deny.
40. Staff bypasses inventory movement approval policy: deny.
41. Staff cancels another store suborder: deny.
42. Delivery Partner changes commercial order fields or refunds: deny.
43. Return approval automatically restocks without approved disposition: deny.

### 20.4 Financial and privilege

44. Customer Support requests masked refund status for an active case: pass within case scope.
45. Customer Support invokes refund reconciliation or provider execution without `refund.reconcile`/`refund.execute`: deny.
46. Platform Administrator invokes refund reconciliation without Finance authority: deny.
47. Finance Administrator or controlled process reconciles refund/provider/ledger evidence: pass if scoped and approved.
48. Finance role initiates settlement without independent approval evidence: deny.
49. Store role processes high-value/cross-seller refund: deny.
50. Customer Support executes or reconciles a refund while lacking separate finance permission: deny.
51. One actor requests and approves the same refund: deny.
52. One actor approves and executes the same provider refund: deny.
53. One actor posts and approves the same ledger correction: deny.
54. Ledger reconciliation actor posts, corrects or reverses an item without a separate permission: deny.
55. One actor initiates and approves the same settlement: deny.
56. Ledger reversal attempts to mutate the original journal instead of creating a reversing journal: deny.
57. Settlement reversal lacks step-up and independent approval: deny.
58. Refund repeated with different or reused request identifiers: no duplicate financial effect.
59. Platform Administrator assigns role or Super role: deny.
60. Super Administrator acts without MFA/step-up: deny.
61. Super Administrator acts in break-glass outside recorded scope: deny and alert.
62. Privileged action is performed and audit evidence is absent: operation must fail closed or enter an explicit durable recovery state.
63. Audit record attempts update/delete: deny.
64. Audit/outbox forwarding is unavailable: business operation behavior follows the approved failure state and source audit evidence remains durable.
65. Audit/outbox replay is duplicated: original event remains represented once and replay is idempotent.

### 20.5 Abuse and recovery

66. Stolen/expired session used after membership revoke: deny.
67. Role cache is stale after revocation: deny from server-side active membership state.
68. Support export tries to include unrelated cases or raw PII: deny or mask.
69. Provider webhook has invalid or mismatched signature: deny before domain processing.
70. Provider webhook repeats an already accepted event identifier: process once and return an idempotent result.
71. Provider webhook has invalid event identity, provider context or replay-window data: deny.
72. Queued job executes after membership revoke or account suspension: deny or compensate.
73. Queued job executes after delivery reassignment, completion or expiry: deny PII/task mutation and cancel stale work.
74. Queued provider operation executes after approval revocation or expiry: deny or route to reconciliation.
75. Direct calls to provider webhook callbacks bypass human RBAC: reject without provider authentication, but never require ordinary human RBAC for a valid webhook.
76. Error response reveals whether an unauthorized object exists: deny with generic response.

Negative tests must run through web and future Android/API clients using fresh identities and direct HTTP/API calls, not only browser UI flows.

## 21. Unresolved decisions requiring approval

The following are unresolved under this document and must not be marked approved:

| Decision | Relevant existing ADR | Recommended treatment pending approval |
|---|---|---|
| Final seller/store authority model | ADR-014 | Hybrid explicit seller organization membership plus active store memberships |
| Store role versus seller role for cross-store operations | ADR-014 | Explicit grant, no implicit sibling-store inheritance |
| Catalog/global-product moderation authority | None; architecture pending | Platform catalog governance under segregated permissions |
| Variant and listing/inventory mapping | ADR-015 | Separate canonical/offer/inventory entities as Phase 22.1.1 proposes |
| Inventory adjustment limits and dual-approval thresholds | ADR-017; ADR-012 | Risk-based limits; no thresholds claimed until approved |
| Parent/suborder state-transition authority | ADR-003 | State machine with explicit actor and role authority |
| Refund allocation, fees and taxes | ADR-007/ADR-018 | Deterministic component allocation; pending approval |
| Return approval, disposition and restocking rules | ADR-019 | Separate approval, refund and disposition; pending approval |
| Payment and settlement roles/operational limits | ADR-005/ADR-008/ADR-012 | Finance role and two-person control; thresholds pending |
| Ledger correction authority and reversal policy | ADR-006/ADR-008 | Segregated finance duties and dual approval |
| MFA factors and step-up provider | ADR-012 | Strong authentication; factors pending security approval |
| Break-glass identities and approval process | ADR-012 | Named, time-limited and dual-controlled |
| Privileged-support data access limits | ADR-012 and privacy review | Case scope, masking and step-up; no approval claimed |
| Account deletion/retention and audit retention | Privacy review / ADR-016 | Prefer deactivation/tombstone; legal retention pending |
| India privacy, tax, payment and agricultural obligations | ADR-010 | Independent qualified review and documented approval required |
| Super Administrator approver and review owner | ADR-012 | TBD |
| Acceptance evidence and security test sign-off | Phase 22.1.1 public-launch gate | Security/operations review with recorded disposition |

No unresolved item in this document or Phase 22.1.1 is approved by this architecture proposal.
