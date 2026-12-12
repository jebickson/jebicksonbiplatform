# Import contract and metrics

CSV uses comma separation and UTF-8. XLSX reads the first sheet. JSON accepts one array of flat objects. Each row represents a transaction or order line. Upload preview displays up to eight rows. The processing limits apply to the raw file, expanded archive, row count, and column count.

| Field | Meaning |
| --- | --- |
| `order_date`, `revenue` | Required transaction date and nonnegative amount. Map alternative headers in the upload form. ISO dates are recommended. |
| `order_id` | Distinct-order grouping. Rows without identifiers receive generated IDs. |
| `customer_id`, `customer_name` | Customer identity and display name. A name can supply identity when the ID column is absent. |
| `product_id`, `product_name`, `category`, `region` | Product identity and dimensions |
| `cost`, `expenses`, `profit` | Cost of sales, operating expenses and net profit. Missing cost and expenses default to zero. Profit defaults to revenue less cost and expenses. |
| `quantity`, `stock` | Sold units and recorded on-hand quantity. Missing quantity defaults to one. A blank stock value means no stock measurement. |
| `unit_price`, `discount` | Optional unit price and fractional discount from 0 to 1. Supplied revenue remains the source of truth. |
| `payment_method`, `order_status` | Payment and order dimensions |

The pipeline normalizes header names, applies explicit mapping, removes exact duplicate source rows, checks missing values, standardizes dates to UTC dates, and rejects rows with invalid dates or supplied numeric values. Decimal amounts are rounded to cents. Distinct customer counts exclude unidentified customers. Unmapped columns survive in the cleaned record’s `extra` object. Zero valid rows fails the import. Quality is the percentage of retained rows multiplied by source cell completeness.

The date range is inclusive. Region and category are exact matches. The previous window ends the day before the effective start and has the same number of days. A missing bound uses the observed start or end for the selected dimensions. Growth uses `(current - previous) / abs(previous)` and is unavailable when the previous value is zero.

Total orders and customers count distinct IDs. Average order value is revenue divided by distinct orders. Margin is profit divided by revenue. All order statuses contribute their recorded amounts, so a returned order must be reflected by the source’s intended accounting values. The importer currently accepts nonnegative revenue and has no return/refund reconciliation logic.

Inventory displays the latest stock observation within the active scope for each product. Product and category charts display top results. The anomaly detector uses up to 10,000 latest matching records and displays up to 100 flags. Forecasting requires 28 observed dates, fills unobserved calendar days with zero, and classifies the last 20% of days as holdout. The regression uses a time trend and weekday indicators. The model with lowest holdout MAE generates the future series. K-means uses standardized RFM features, with the display labels assigned by mean customer spend.

The included retail dataset uses fixed-seed fictional customer labels and contained dates starting in 2024. The demo loader labels the resulting dataset Synthetic. Exports include the same synthetic flag.

## Executive signals and scenario assumptions

The executive summary uses the current filtered KPIs and product ranking. The business health score gives up to 40 points for profit margin (0% to 20%), 30 for revenue change (−10% to +10%), 20 for customer change (−10% to +10%), and 10 for operating expenses as a share of revenue (30% to 0%). Each component changes linearly and clips at its endpoints. The final score divides earned points by the available weight. Growth factors require a previous period with records and a nonzero comparison value. The score is unavailable when no factor can be calculated.

The insights rules compare the current and previous periods, rank products by recorded profit, identify revenue leaders among known customers, and compare regional margins where there are at least five orders. A seasonal signal requires the same calendar month to exceed its annual monthly average by 15% in at least two complete years. Isolation Forest signals are model flags for review. The app computes alerts for the current filters when opening Insights.

The simulator uses aggregated sold units and variable costs to calculate weighted price and cost. It uses recorded list-price totals where consistent with recorded revenue, otherwise derives them from a usable discount or uses recorded net revenue. Its baseline discount reconciles the weighted price with recorded revenue. Projected revenue is units × adjusted price × (1 − discount). Projected profit subtracts cost of sales and fixed operating expenses. Break-even is fixed expenses divided by positive contribution per unit, rounded up. The modeled baseline profit may differ from a supplied profit column. The simulator holds product mix constant and does not estimate changes in demand due to price.

The forecast can model either daily revenue or recorded daily profit. Profit projections may be negative. Both use the same chronological holdout and model selection method.
