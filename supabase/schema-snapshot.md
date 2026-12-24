# Schema snapshot (columns only), 2026-12-24

Source: PostgREST OpenAPI of the production project (read-only). No constraints, indexes, policies or triggers:
for those run `scripts/schema-dump.sh` (needs DB access).

## billing_events

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid |  |
| stripe_event_id | text | yes |
| event_type | text | yes |
| status | text | yes |
| metadata | jsonb | yes |
| created_at | timestamp with time zone | yes |

## bookings

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| master_id | uuid |  |
| date | text | yes |
| time_slot | text | yes |
| client_name | text | yes |
| client_phone | text | yes |
| service_name | text |  |
| price_cents | integer |  |
| status | text | yes |
| created_at | timestamp with time zone | yes |
| client_email | text |  |
| start_time | timestamp with time zone |  |
| reminder_at | timestamp with time zone |  |
| reminder_sent | boolean |  |
| reminder_sent_at | timestamp with time zone |  |
| end_time | timestamp with time zone | yes |
| duration_min | integer | yes |

## calendar_blocks

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| staff_id | uuid |  |
| start_time | timestamp with time zone | yes |
| end_time | timestamp with time zone | yes |
| reason | text | yes |
| created_at | timestamp with time zone | yes |
| updated_at | timestamp with time zone | yes |
| type | text | yes |

## email_otps

| column | type | required |
|---|---|---|
| email | text | yes |
| code | text | yes |
| user_id | uuid | yes |
| expires_at | timestamp with time zone | yes |

## onboarding_progress

| column | type | required |
|---|---|---|
| org_id | uuid | yes |
| step_salon_name | boolean | yes |
| step_category | boolean | yes |
| step_timezone | boolean | yes |
| step_first_staff | boolean | yes |
| step_working_hours | boolean | yes |
| step_preview | boolean | yes |
| completed_at | timestamp with time zone |  |
| created_at | timestamp with time zone | yes |

## organizations

| column | type | required |
|---|---|---|
| id | uuid | yes |
| slug | text | yes |
| name | text | yes |
| owner_id | uuid | yes |
| plan_id | public.plan_id | yes |
| stripe_customer_id | text |  |
| stripe_subscription_id | text |  |
| sub_status | public.sub_status | yes |
| trial_ends_at | timestamp with time zone | yes |
| current_period_end | timestamp with time zone |  |
| cancel_at_period_end | boolean | yes |
| timezone | text | yes |
| created_at | timestamp with time zone | yes |
| updated_at | timestamp with time zone | yes |
| business_category | text |  |
| logo_url | text |  |
| address | text |  |
| phone | text |  |
| owner_name | text |  |
| owner_avatar_url | text |  |
| instagram | text |  |
| facebook | text |  |
| tiktok | text |  |
| work_start | text | yes |
| work_end | text | yes |

## plans

| column | type | required |
|---|---|---|
| id | public.plan_id | yes |
| name | text | yes |
| price_month_cents | integer | yes |
| price_year_cents | integer | yes |
| max_staff | integer |  |
| sms_enabled | boolean | yes |
| analytics_enabled | boolean | yes |
| stripe_price_monthly | text | yes |
| stripe_price_yearly | text | yes |

## services

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| name | text | yes |
| price_cents | integer | yes |
| duration_min | integer | yes |
| is_active | boolean | yes |
| created_at | timestamp with time zone | yes |

## sms_consent

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| phone | text | yes |
| client_name | text |  |
| consented | boolean | yes |
| consent_text | text |  |
| ip_address | inet |  |
| user_agent | text |  |
| opted_out_at | timestamp with time zone |  |
| created_at | timestamp with time zone | yes |

## staff

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| name | text | yes |
| role | text | yes |
| email | text |  |
| phone | text |  |
| avatar_url | text |  |
| is_active | boolean | yes |
| created_at | timestamp with time zone | yes |

## staff_schedule

| column | type | required |
|---|---|---|
| id | uuid | yes |
| staff_id | uuid | yes |
| org_id | uuid | yes |
| day_of_week | smallint | yes |
| is_day_off | boolean | yes |
| work_start | time without time zone |  |
| work_end | time without time zone |  |
| break_start | time without time zone |  |
| break_end | time without time zone |  |
| created_at | timestamp with time zone | yes |
| updated_at | timestamp with time zone | yes |

## subscriptions

| column | type | required |
|---|---|---|
| id | uuid | yes |
| org_id | uuid | yes |
| stripe_subscription_id | text | yes |
| stripe_customer_id | text | yes |
| plan_id | public.plan_id | yes |
| status | public.sub_status | yes |
| interval | public.plan_intvl | yes |
| current_period_start | timestamp with time zone | yes |
| current_period_end | timestamp with time zone | yes |
| trial_start | timestamp with time zone |  |
| trial_end | timestamp with time zone |  |
| canceled_at | timestamp with time zone |  |
| cancel_at_period_end | boolean | yes |
| created_at | timestamp with time zone | yes |
| updated_at | timestamp with time zone | yes |

## vacation_blocks

| column | type | required |
|---|---|---|
| id | uuid | yes |
| staff_id | uuid | yes |
| org_id | uuid | yes |
| date_from | date | yes |
| date_to | date | yes |
| note | text |  |
| created_at | timestamp with time zone | yes |

RPC exposed: booked_slots, create_booking
