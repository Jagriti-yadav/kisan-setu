# Entity relationship diagram

```mermaid
erDiagram
    USER ||--o| FARMER_PROFILE : has
    USER ||--o{ OPERATOR_ASSIGNMENT : receives
    PROCUREMENT_CENTRE ||--o{ OPERATOR_ASSIGNMENT : has
    PROCUREMENT_CENTRE }o--o{ CROP : supports
    CROP ||--o{ CROP_RATE : priced_by
    PROCUREMENT_SEASON ||--o{ CROP_RATE : governs
    PROCUREMENT_CENTRE o|--o{ CROP_RATE : overrides
    PROCUREMENT_CENTRE ||--o{ PROCUREMENT_SLOT : offers
    CROP ||--o{ PROCUREMENT_SLOT : scheduled_for
    PROCUREMENT_SEASON ||--o{ PROCUREMENT_SLOT : contains
    USER ||--o{ BOOKING : makes
    PROCUREMENT_CENTRE ||--o{ BOOKING : receives
    CROP ||--o{ BOOKING : requested
    PROCUREMENT_SLOT ||--o{ BOOKING : reserves
    BOOKING ||--o{ BOOKING_STATUS_HISTORY : records
    USER ||--o{ BOOKING_STATUS_HISTORY : changes
    BOOKING ||--o{ WEIGHMENT_RECORD : weighs
    USER ||--o{ WEIGHMENT_RECORD : operates
    BOOKING ||--o{ QUALITY_ASSESSMENT : assesses
    USER ||--o{ QUALITY_ASSESSMENT : operates
    BOOKING ||--o| PROCUREMENT_RECEIPT : produces
    USER ||--o{ PROCUREMENT_RECEIPT : receives
    PROCUREMENT_CENTRE ||--o{ PROCUREMENT_RECEIPT : issues
    CROP ||--o{ PROCUREMENT_RECEIPT : covers
    CROP_RATE o|--o{ PROCUREMENT_RECEIPT : applies
    BOOKING ||--o| PAYMENT : paid_by
    USER ||--o{ NOTIFICATION : receives
    USER ||--o{ COMPLAINT : files
    BOOKING o|--o{ COMPLAINT : concerns
    USER o|--o{ AUDIT_LOG : performs
    USER ||--o{ REFRESH_TOKEN : owns
    PROCUREMENT_CENTRE ||--o{ TOKEN_SEQUENCE : sequences

    USER {
        ObjectId _id
        string name
        string phone UK
        string email
        string role
        boolean isActive
    }
    FARMER_PROFILE {
        ObjectId user FK
        object personal
        object address
        object agricultural
        decimal landholdingArea
        string maskedAccountNumber
    }
    PROCUREMENT_CENTRE {
        ObjectId _id
        string centreCode UK
        string name
        string district
        string state
        point location
        boolean isActive
    }
    OPERATOR_ASSIGNMENT {
        ObjectId operator FK
        ObjectId centre FK
        boolean isPrimary
        string status
    }
    CROP {
        ObjectId _id
        string cropCode UK
        string name
        string category
        string unit
    }
    PROCUREMENT_SEASON {
        ObjectId _id
        string name
        date startDate
        date endDate
        string jurisdiction
    }
    CROP_RATE {
        ObjectId crop FK
        ObjectId season FK
        ObjectId centre FK
        decimal msp
        decimal procurementRate
        date effectiveFrom
        string officialSource
    }
    PROCUREMENT_SLOT {
        ObjectId centre FK
        ObjectId crop FK
        ObjectId season FK
        date date
        string startTime
        string endTime
        int capacity
        int bookedCount
    }
    BOOKING {
        ObjectId farmer FK
        ObjectId centre FK
        ObjectId crop FK
        ObjectId slot FK
        string bookingCode UK
        string token UK
        decimal estimatedQuantity
        date procurementDate
        string status
    }
    BOOKING_STATUS_HISTORY {
        ObjectId booking FK
        string previousStatus
        string newStatus
        ObjectId actor FK
        datetime changedAt
    }
    WEIGHMENT_RECORD {
        ObjectId booking FK
        decimal grossWeight
        decimal tareWeight
        decimal netWeight
        ObjectId operator FK
    }
    QUALITY_ASSESSMENT {
        ObjectId booking FK
        decimal moisturePercentage
        string qualityGrade
        decimal acceptedQuantity
        decimal rejectedQuantity
        ObjectId operator FK
    }
    PROCUREMENT_RECEIPT {
        ObjectId booking FK
        string receiptNumber UK
        decimal acceptedQuantity
        decimal procurementRate
        decimal payableAmount
    }
    PAYMENT {
        ObjectId booking FK
        decimal amount
        string status
        string paymentMethod
        string transactionReference
    }
    NOTIFICATION {
        ObjectId user FK
        string type
        string title
        string inAppStatus
    }
    COMPLAINT {
        ObjectId farmer FK
        ObjectId booking FK
        string ticketNumber UK
        string category
        string status
    }
    AUDIT_LOG {
        ObjectId actor FK
        string action
        string entityType
        string entityId
        datetime occurredAt
    }
    SYSTEM_CONFIG {
        string key UK
        mixed value
        string description
    }
    REFRESH_TOKEN {
        ObjectId user FK
        string tokenHash UK
        datetime expiresAt
        datetime revokedAt
    }
    TOKEN_SEQUENCE {
        string _id PK
        ObjectId centre FK
        string procurementDateKey
        int seq
    }
```

`UK` denotes a unique index and `FK` a Mongoose ObjectId reference. Optional
references and one-to-many cardinalities reflect the schema; for example, a
booking may have multiple status-history, weighment and quality-assessment
records, but at most one receipt and one payment.
