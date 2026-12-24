# Glow Beauty AI

A portfolio demonstration of an AI-assisted beauty and skincare concierge with an appointment-request workflow and an administrator/staff dashboard.

**Live demo:** https://luxury-beauty-ai-5zz.pages.dev  
**Booking demo:** https://luxury-beauty-ai-5zz.pages.dev/booking.html  
**Repository:** https://github.com/mrinmoycontent/luxury-beauty-ai

> **Important:** Glow Beauty AI is an experimental portfolio software demonstration. It is not an operating salon, clinic, or beauty business. Appointment submissions are test records only and do not create real appointments or service commitments. Use fictional demonstration data only. Do not submit real customer details, medical information, payment information, or other sensitive personal data.

## Overview

Glow Beauty AI demonstrates how a beauty-focused service interface can combine conversational AI, appointment requests, and basic business operations in one web application.

The project has two main experiences:

- **Public experience:** a skincare AI concierge, educational treatment information, appointment-request form, date-based availability, and chat feedback.
- **Admin/staff experience:** authenticated dashboard access, customer and appointment views, appointment status management, staff account creation (administrator only), and a business-focused AI assistant.

## Features

### Public booking and concierge
- Skincare routine and ingredient education through an AI chat interface.
- General explanations of beauty and skincare treatments.
- Appointment-request form with date selection and hourly availability from 9:00 AM to 6:00 PM.
- Server-side booking validation and database-side slot reservation.
- Appointment status and availability handling.
- Optional post-chat star rating.
- Demo-use notices and a reminder that AI guidance is educational, not medical diagnosis or professional dermatological advice.

### Administrator and staff dashboard
- Supabase authentication, session restoration, sign-out, and password recovery.
- Administrator and staff access paths.
- Customer record overview with role-sensitive contact-detail visibility.
- Appointment list and status workflow: pending, confirmed, cancelled, and completed.
- Administrator-only staff account creation.
- Business AI assistant for administrative appointment enquiries.

### Server-side API protections
- Cloudflare Pages Functions keep privileged Supabase and AI credentials on the server.
- Request validation, request-size limits, origin checks on relevant write endpoints, and rate-limit checks.
- Public API responses avoid exposing internal database error details.
- Cloudflare KV is used for request counters. These counters are best-effort rate limiting; KV is eventually consistent and should not be treated as a strict atomic/global rate limiter.

## Technology

- HTML, CSS, and vanilla JavaScript
- Tailwind CSS (CDN)
- Supabase JavaScript client v2
- Supabase Auth and Postgres (including database functions/RPCs)
- Groq API for AI responses
- Cloudflare Pages and Pages Functions
- Cloudflare Workers KV binding for rate-limit counters
- Google Fonts: Playfair Display and Inter

There is no application bundler or build step in the current static-site setup.

## Application structure

```text
.
├── index.html                 # Admin/staff login and dashboard interface
├── booking.html               # Public booking and AI concierge interface
├── booking.js                 # Booking, availability, chat and review interactions
├── customers.js               # Customer dashboard data and role-aware rendering
├── appointments.js            # Appointment listing and status updates
├── functions/
│   └── api/
│       ├── health.js          # API health endpoint
│       ├── chat.js            # Public skincare concierge
│       ├── admin-chat.js      # Authenticated business AI assistant
│       ├── book.js            # Appointment request endpoint
│       ├── availability.js    # Available-slot endpoint
│       ├── review.js          # Chat rating endpoint
│       └── create-staff.js    # Administrator-only staff creation
├── DESIGN.md                  # Visual design system and brand guidance
└── screen.png                 # Project screenshot
```

## Architecture

1. The browser serves the static HTML, CSS, and JavaScript pages from Cloudflare Pages.
2. The browser uses the Supabase client with a public/publishable key for authentication and permitted dashboard queries.
3. Sensitive operations are handled by Cloudflare Pages Functions.
4. Pages Functions call Supabase using server-side secrets where elevated access is required.
5. The AI endpoints call Groq from the server; the Groq API key is not intended to be exposed in browser code.
6. Appointment availability is read through the Supabase RPC `get_available_slots`. Booking submission uses the database RPC `create_booking_if_available` to validate and reserve a slot.
7. The customer and staff dashboard relies on Supabase row-level security and role-specific database permissions/RPCs.

### API routes

| Method | Route | Purpose |
|---|---|---|
| GET | `/api/health` | Basic API health response |
| POST | `/api/chat` | Public skincare concierge |
| POST | `/api/admin-chat` | Authenticated business/appointment assistant |
| POST | `/api/book` | Submit a demo appointment request |
| GET | `/api/availability?date=YYYY-MM-DD` | Retrieve hourly slot availability |
| POST | `/api/review` | Submit a chat experience rating |
| POST | `/api/create-staff` | Create a staff account with administrator authorisation |

## Configuration

### 1. Supabase

Create/configure a Supabase project and provide the application with:

- Project URL
- Public/publishable client key for browser authentication and permitted client queries
- Database tables, RLS policies, and RPC functions expected by the application

The current application integration uses the following database objects:

- Tables: `appointments`, `customers`, `enquiries`, and `chat_reviews`
- Booking RPCs: `get_available_slots` and `create_booking_if_available`
- Staff RPCs: `staff_list_customers` and `staff_update_appointment_status`

The database schema, policies, and SQL function definitions must match the application code. They are managed in Supabase and are not included as a migration bundle in this repository.

**Security requirements:**
- Enable and verify Row Level Security on tables containing customer or appointment data.
- Keep the service-role key out of browser code and source control.
- Restrict administrator and staff operations using database policies and server-side authorisation.
- Use fictional records for this portfolio demonstration.

### 2. Cloudflare Pages environment

Deploy the repository as a Cloudflare Pages project with Pages Functions enabled.

Configure these server-side secrets in the Cloudflare Pages project:

| Variable | Type | Purpose |
|---|---|---|
| `SUPABASE_URL` | Secret/environment variable | Supabase project URL used by server functions |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret | Privileged server-side Supabase access |
| `GROQ_API_KEY` | Secret | Server-side Groq API access |

The browser also needs the Supabase project URL and its public/publishable key in the client configuration in `index.html`. A public/publishable key is designed for browser use; it must rely on correctly configured RLS and must never be replaced with the service-role key.

### 3. Cloudflare KV

Create or select a Workers KV namespace and bind it to the Pages project using this exact binding name:

```text
RATE_LIMIT
```

The application uses this binding for request counters in selected API endpoints. If the binding is missing, protected endpoints may return a service-unavailable response.

### 4. Deploy

1. Push the project to the GitHub repository.
2. In Cloudflare Pages, connect the repository.
3. Set the production branch to `main`.
4. Use the repository root as the build directory.
5. No build command is required for the current static HTML/JavaScript implementation.
6. Add the environment variables/secrets and the `RATE_LIMIT` KV binding.
7. Deploy and open the production URL.

## Appointment status behaviour

The availability function generates hourly slots between 9:00 AM and 6:00 PM in the Asia/Kolkata time zone.

The current availability logic treats statuses as follows:

| Appointment status | Effect on availability |
|---|---|
| `pending` | Slot is occupied |
| `confirmed` | Slot is occupied |
| `completed` | Does not block a future slot |
| `cancelled` | Does not block a future slot |

Slots whose end time has already passed for the current date are returned as `past`. The booking RPC should independently enforce slot availability at submission time to prevent conflicting reservations.

## Local development

The project is a static site with Cloudflare Pages Functions. For local development, use the Cloudflare Pages development environment so the `/api/*` functions and configured bindings are available. Configure local secrets through the supported local Cloudflare development workflow; do not commit secret files.

A plain static file server can display the HTML, but API-backed features will not work unless the Pages Functions and required environment bindings are available.

## Privacy and responsible use

- This project is labelled as a portfolio demonstration in its user interface.
- Use fictional/demo data only.
- Do not enter real customer contact information, medical or health information, payment details, or other sensitive personal data.
- AI responses are general educational information and are not medical advice, diagnosis, or a substitute for a qualified professional.
- No real salon services, prices, treatment availability, or appointment commitments are represented by this demo.
- Before adapting this software for a real business, complete a separate privacy, security, legal, accessibility, and operational review; configure production-grade monitoring and rate limiting; and establish appropriate data-retention and consent practices.

## Known scope and limitations

- This is a portfolio demonstration, not a production-ready clinic management or medical system.
- Verified clinic service catalogues, prices, treatment durations, offers, and opening hours are not connected.
- Appointment submissions are demonstration records only.
- The AI concierge provides general skincare education and must not diagnose conditions or prescribe treatments.
- Rate limiting based on Cloudflare KV counters is best-effort because KV is eventually consistent.
- Database setup and RLS/RPC definitions must be configured separately in Supabase.

## Design

The interface follows a modern luxury SaaS direction with a restrained black, ivory, and gold palette. Playfair Display is used for editorial headings and Inter for functional interface text. See [DESIGN.md](./DESIGN.md) for the design tokens, typography, spacing, and component guidance.

## License

No open-source license is currently specified in this repository. All rights remain with the repository owner unless a license is added.
