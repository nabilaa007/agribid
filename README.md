# AgriBid – Government-Supervised Agricultural Bidding Platform

AgriBid is a web application that connects farmers directly with wholesale buyers through a transparent, rule-based bidding system. Supervised by the Upazila Nirbahi Officer (UNO), the platform ensures crop verification, regulated bidding, transparent price comparisons, and accountable agricultural trading.

## Problem Statement

Farmers often depend on middlemen without knowing fair market prices, while buyers have difficulty verifying crop quantity and quality. Local authorities also lack an efficient way to monitor suspicious bidding activities and maintain transparent agricultural transactions.

AgriBid addresses these challenges through a centralized database system that automates bidding regulations, maintains inspection and bid records, and improves transparency in agricultural trading.

## Key Features

1. **Regulation-Driven Bidding:** Automatically validates bids against UNO-defined rules, including minimum bid increments, maximum bidding duration, and permitted price ranges.

2. **Crop Verification Gate:** Ensures crops remain unavailable to buyers until an agricultural officer verifies their quantity and quality.

3. **Transparent Bid History:** Maintains permanent records of bids, including bid amounts, bidders, and timestamps.

4. **Historical Price Comparison:** Displays government reference prices alongside recent average selling prices to help buyers and officers evaluate offers.

5. **Suspicious Bid Flagging:** Identifies unusual bidding patterns and flags suspicious activities for UNO review.

6. **Crop Lot Aggregation & Combined Bidding:** Groups multiple listings of the same crop type and grade into a single lot for combined bidding.

7. **Supply, Demand & Price Reports:** Provides the UNO with reports on crop supply, bid volume, average winning prices, completed transactions, and top-performing crops.

## User Roles

| Role | Responsibilities |
|---|---|
| Buyer | Registers with a trade license, browses verified crops, and places bids. |
| Agricultural Officer | Inspects crops and verifies their quantity and quality. |
| UNO (Admin) | Registers farmers, establishes bidding rules, reviews suspicious bids, handles complaints, and monitors reports. |

## Technology Stack

- **Frontend:** React.js
- **Backend:** Python (FastAPI)
- **Database:** MySQL
- **Development Tools:** VS Code, XAMPP, Git, GitHub

## Database Management

AgriBid uses a relational MySQL database to manage users, buyers, agricultural officers, crop categories, crop inspections, bids, bidding regulations, payments, audit logs.

The database maintains relationships between entities, enforces business rules, and preserves historical records to ensure data consistency and transparency.

## Project Objective

The goal of AgriBid is to reduce middleman dependency and create a more transparent agricultural marketplace where farmers and wholesale buyers can participate in regulated bidding under government supervision.

---

**AgriBid – Making Agricultural Trading More Transparent.**
