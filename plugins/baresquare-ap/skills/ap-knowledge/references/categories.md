# Expense Category Classification Rules

Detailed rules for assigning expenses to categories. When multiple categories could apply, use the primary purpose of the expense.

## SaaS/Software

Assign when the expense is for a software subscription, cloud service, or digital tool license.

Keywords: subscription, license, cloud, SaaS, annual plan, monthly plan, seats, users, API, hosting, domain, SSL

Known vendors:
- AWS, Amazon Web Services → SaaS/Software
- Google Cloud, Google Workspace → SaaS/Software
- Slack Technologies → SaaS/Software
- GitHub → SaaS/Software
- Anthropic → SaaS/Software
- Vercel, Netlify, Heroku → SaaS/Software
- Figma, Miro → SaaS/Software
- HubSpot, Salesforce → SaaS/Software
- Notion, Confluence → SaaS/Software
- Zoom, Microsoft 365 → SaaS/Software

Edge cases:
- Domain registrations → SaaS/Software (not Office)
- SSL certificates → SaaS/Software
- One-time software purchases → SaaS/Software

## Office

Assign when the expense is for physical workspace, utilities, supplies, or coworking.

Keywords: rent, lease, office, coworking, utilities, electricity, internet, furniture, supplies, cleaning, maintenance

Known vendors:
- White Collar Factory → Office
- WeWork → Office
- Cosmote, Vodafone (internet) → Office
- DEI/ΔΕΔΔΗΕ (electricity) → Office

Edge cases:
- Home office equipment → Office
- Office snacks/coffee → Office (not Travel)
- Network downtime notices → NOISE (not an expense)

## Travel

Assign when the expense is for business travel including transport, accommodation, and meals during travel.

Keywords: flight, hotel, booking, airfare, taxi, uber, train, accommodation, per diem, travel

Known vendors:
- Airlines (BA, Aegean, Ryanair, etc.) → Travel
- Booking.com, Airbnb → Travel
- Uber, Bolt, Beat → Travel
- Trainline, TRAINOSE → Travel

Edge cases:
- Daily commute → Office (not Travel)
- Client dinner (not while traveling) → Professional Services
- Conference registration → Professional Services (not Travel)
- Conference hotel → Travel

## Professional Services

Assign when the expense is for external expertise: legal, accounting, consulting, recruitment, auditing.

Keywords: consulting, legal, audit, accounting, advisory, recruitment, lawyer, counsel, tax advisor

Known vendors:
- Law firms → Professional Services
- Accounting firms (e.g., PwC, Deloitte, Grant Thornton) → Professional Services
- Recruitment agencies → Professional Services

Edge cases:
- Tax filing fees → Professional Services
- Company formation costs → Professional Services
- Freelance developers → SaaS/Software (if building product) or Professional Services (if advisory)

## Banking Fees

Assign when the expense is a charge from a financial institution for their services.

Keywords: bank fee, FX fee, commission, wire transfer fee, card fee, account maintenance, interest

Known vendors:
- Revolut → Banking Fees
- Eurobank → Banking Fees
- Any bank or payment processor charging a fee → Banking Fees

Edge cases:
- FX conversion loss → Banking Fees
- Payment processing fees (Stripe, PayPal) → Banking Fees
- Interest payments on loans → Banking Fees

## Payroll

Assign when the expense is related to employee compensation or benefits.

Keywords: salary, payroll, EFKA, social security, contribution, gym, benefit, insurance, bonus

Known vendors:
- EFKA (Greek social security) → Payroll
- Gymnasium/fitness subscriptions for employees → Payroll
- Health insurance providers → Payroll
- Payroll service providers → Payroll

Edge cases:
- Contractor payments → Professional Services (not Payroll)
- Employee training → Professional Services
- Team building events → Office

## Other

Assign when the expense does not clearly fit any of the above categories.

Examples:
- Charitable donations
- Government fees not related to professional services
- Miscellaneous one-off expenses
- Fines or penalties
