# CEOS — Chanarma Enterprises Operational Software

Dedicated operational ERP for **Chanarma Enterprises** (Civil, Core Cutting, Hilti/RE500 Chemical Anchoring, Drilling, Breaker & Pile Breaking Contractor).

## Quick Start

```bash
npm run db:push
npm run db:seed
npm run dev
```

Open `http://localhost:3000` in your browser.

## Demo Login Accounts

| Role | Email | Password |
| :--- | :--- | :--- |
| **Admin** | `admin@chanarma.in` | `admin123` |
| **Project Manager** | `pm@chanarma.in` | `pm123` |
| **Site Engineer** | `site@chanarma.in` | `site123` |
| **Accounts** | `accounts@chanarma.in` | `acc123` |
| **Operator (Ajay)** | `ajay@chanarma.in` | `op123` |

## Modules Included

- **Dashboard**: Active sites, inventory & fleet status, global search & filter, monthly advances, pending approvals & 45-day/cheque countdowns, circulars, quick shortcuts.
- **Site / Operator Schedule**: Today Entry (`1.0x` 9–6, `1.5x` till 9 PM, `2.0x` till 12 AM), Yesterday OT / Multi-Site Entry, Daily Work Done (with helper pairing; transfers to Date Summary on Save), `1–31` Monthly Schedule Matrix, `1–31` Advances Matrix.
- **Entry Logs & Approvals**: GPS Camera Operator Input Approvals, 45-day Sales Invoice Received countdown, Cash & Cheque Received (cheque maturity countdown + invoice reconciliation), Quotations & Work Orders (version-controlled, amendments require Variation Sheet), Escalation & Repairing Utilization.
- **Billing**: GST Invoice, Without GST, RA Bills, BOQ Bills, TA Bills, PI, TI, CN (deducts from linked invoice), DN, Version History & Editor Audit Trail, PI→TI conversion, A4 Print/PDF.
- **Procurement & Inventory**: Purchases (Spares, Machinery/Tools/Wire, A-to-Z), Products stock, Delivery Challans, Machine Fleet Logs, Repairing Utilization.
- **Financials**: Client/Site/User Petty Cash/Sales/DC Ledgers, Admin-Approval-Gated Payables, Outstanding Receivables, Retention & TDS, Multi-Company & Wage/Advance Reconciliation.
- **Estimation & Escalation**: Diamond Segments, Hilti RE500 Consumption, Services Calculation, 3-Month Running Estimation, Site Profitability (`Work Done Revenue - Site Costing`), Escalation Challans & WO Amendments.
- **Reports**: Product Inwards/Outwards, Purchase Bill Payable/Reconcile, Site-Wise Costing, Monthly Revenue, Repairing Cost Summary, CSV Exports.
