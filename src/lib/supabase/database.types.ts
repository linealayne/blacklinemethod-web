
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.1'
  }
  "public": {
          Tables: {
            "audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"actor_role": string | null,"at": string,"client_id": string | null,"entity": string,"entity_id": string | null,"id": number,"meta": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"actor_role"?: string | null,"at"?: string,"client_id"?: string | null,"entity": string,"entity_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"actor_role"?: string | null,"at"?: string,"client_id"?: string | null,"entity"?: string,"entity_id"?: string | null,"id"?: never,"meta"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"checkins": {
                  Row: {
                    "adherence": number | null,"client_id": string,"coach_reply": string | null,"energy": number | null,"id": string,"notes": string | null,"photo_paths": (string)[],"replied_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"sleep_hours": number | null,"stress": number | null,"submitted_at": string,"updated_at": string,"week_start": string,"weight": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "adherence"?: number | null,"client_id": string,"coach_reply"?: string | null,"energy"?: number | null,"id"?: string,"notes"?: string | null,"photo_paths"?: (string)[],"replied_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sleep_hours"?: number | null,"stress"?: number | null,"submitted_at"?: string,"updated_at"?: string,"week_start": string,"weight"?: number | null
                  }
                  Update: {
                    "adherence"?: number | null,"client_id"?: string,"coach_reply"?: string | null,"energy"?: number | null,"id"?: string,"notes"?: string | null,"photo_paths"?: (string)[],"replied_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"sleep_hours"?: number | null,"stress"?: number | null,"submitted_at"?: string,"updated_at"?: string,"week_start"?: string,"weight"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "checkins_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "checkins_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"client_notes": {
                  Row: {
                    "author_id": string,"body": string,"client_id": string,"created_at": string,"id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string,"body": string,"client_id": string,"created_at"?: string,"id"?: string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string,"body"?: string,"client_id"?: string,"created_at"?: string,"id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "client_notes_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "client_notes_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"clients": {
                  Row: {
                    "checkin_day": number,"coach_id": string | null,"created_at": string,"email": string | null,"full_name": string,"glide_username": string | null,"id": string,"invited_at": string | null,"notes": string | null,"pending_coach_email": string | null,"phone": string | null,"plan_type": string | null,"profile_id": string | null,"start_date": string | null,"status": string,"stripe_customer_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checkin_day"?: number,"coach_id"?: string | null,"created_at"?: string,"email"?: string | null,"full_name": string,"glide_username"?: string | null,"id"?: string,"invited_at"?: string | null,"notes"?: string | null,"pending_coach_email"?: string | null,"phone"?: string | null,"plan_type"?: string | null,"profile_id"?: string | null,"start_date"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "checkin_day"?: number,"coach_id"?: string | null,"created_at"?: string,"email"?: string | null,"full_name"?: string,"glide_username"?: string | null,"id"?: string,"invited_at"?: string | null,"notes"?: string | null,"pending_coach_email"?: string | null,"phone"?: string | null,"plan_type"?: string | null,"profile_id"?: string | null,"start_date"?: string | null,"status"?: string,"stripe_customer_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "clients_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "clients_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contract_versions": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"published_at": string | null,"status": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"published_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"version": number
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"published_at"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"document_clients": {
                  Row: {
                    "client_id": string,"created_at": string,"document_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"document_id": string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"document_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_clients_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_clients_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "created_at": string,"description": string | null,"file_name": string | null,"file_path": string,"id": string,"mime_type": string | null,"owner_id": string,"size_bytes": number | null,"title": string,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"file_name"?: string | null,"file_path": string,"id"?: string,"mime_type"?: string | null,"owner_id"?: string,"size_bytes"?: number | null,"title": string,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"file_name"?: string | null,"file_path"?: string,"id"?: string,"mime_type"?: string | null,"owner_id"?: string,"size_bytes"?: number | null,"title"?: string,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "client_id": string,"created_at": string,"current_value": number | null,"description": string | null,"due_date": string | null,"id": string,"start_value": number | null,"status": string,"target_value": number | null,"title": string,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"created_at"?: string,"current_value"?: number | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"start_value"?: number | null,"status"?: string,"target_value"?: number | null,"title": string,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"created_at"?: string,"current_value"?: number | null,"description"?: string | null,"due_date"?: string | null,"id"?: string,"start_value"?: number | null,"status"?: string,"target_value"?: number | null,"title"?: string,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goals_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"intake_questions": {
                  Row: {
                    "active": boolean,"created_at": string,"help_text": string | null,"id": string,"kind": string,"options": NonNullable<Json>,"position": number,"prompt": string,"required": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"help_text"?: string | null,"id"?: string,"kind"?: string,"options"?: NonNullable<Json>,"position"?: number,"prompt": string,"required"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"help_text"?: string | null,"id"?: string,"kind"?: string,"options"?: NonNullable<Json>,"position"?: number,"prompt"?: string,"required"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lab_markers": {
                  Row: {
                    "catalog_id": string | null,"client_id": string,"coach_note": string | null,"created_at": string,"flag": string | null,"id": string,"marker": string,"position": number,"reference_high": number | null,"reference_low": number | null,"report_id": string,"unit": string | null,"updated_at": string,"value": number
                  }
                  ComputedFields: never
                  Insert: {
                    "catalog_id"?: string | null,"client_id": string,"coach_note"?: string | null,"created_at"?: string,"flag"?: never,"id"?: string,"marker": string,"position"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"report_id": string,"unit"?: string | null,"updated_at"?: string,"value": number
                  }
                  Update: {
                    "catalog_id"?: string | null,"client_id"?: string,"coach_note"?: string | null,"created_at"?: string,"flag"?: never,"id"?: string,"marker"?: string,"position"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"report_id"?: string,"unit"?: string | null,"updated_at"?: string,"value"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_markers_catalog_id_fkey"
      columns: ["catalog_id"]
isOneToOne: false
      referencedRelation: "marker_catalog"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_markers_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_markers_report_id_fkey"
      columns: ["report_id"]
isOneToOne: false
      referencedRelation: "lab_reports"
      referencedColumns: ["id"]
    }
                  ]
                },"lab_reports": {
                  Row: {
                    "client_id": string,"coach_note": string | null,"created_at": string,"created_by": string | null,"file_name": string | null,"file_path": string | null,"id": string,"lab_name": string | null,"report_date": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"coach_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"id"?: string,"lab_name"?: string | null,"report_date": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"coach_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"file_name"?: string | null,"file_path"?: string | null,"id"?: string,"lab_name"?: string | null,"report_date"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lab_reports_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lab_reports_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"marker_catalog": {
                  Row: {
                    "active": boolean,"category": string | null,"created_at": string,"id": string,"name": string,"position": number,"reference_high": number | null,"reference_low": number | null,"unit": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"category"?: string | null,"created_at"?: string,"id"?: string,"name": string,"position"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"category"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"position"?: number,"reference_high"?: number | null,"reference_low"?: number | null,"unit"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"meal_plans": {
                  Row: {
                    "client_id": string | null,"coach_note": string | null,"content": NonNullable<Json>,"created_at": string,"id": string,"is_template": boolean,"kind": string,"owner_id": string,"pdf_name": string | null,"pdf_path": string | null,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"coach_note"?: string | null,"content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_template"?: boolean,"kind"?: string,"owner_id"?: string,"pdf_name"?: string | null,"pdf_path"?: string | null,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string | null,"coach_note"?: string | null,"content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_template"?: boolean,"kind"?: string,"owner_id"?: string,"pdf_name"?: string | null,"pdf_path"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meal_plans_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "meal_plans_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"onboarding": {
                  Row: {
                    "client_id": string,"completed_at": string | null,"contract_version": number | null,"contract_version_id": string | null,"created_at": string,"intake_answers": NonNullable<Json>,"intake_submitted_at": string | null,"payment_completed_at": string | null,"signed_at": string | null,"signed_ip": unknown,"signed_name": string | null,"signed_user_agent": string | null,"step": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id": string,"completed_at"?: string | null,"contract_version"?: number | null,"contract_version_id"?: string | null,"created_at"?: string,"intake_answers"?: NonNullable<Json>,"intake_submitted_at"?: string | null,"payment_completed_at"?: string | null,"signed_at"?: string | null,"signed_ip"?: unknown,"signed_name"?: string | null,"signed_user_agent"?: string | null,"step"?: string,"updated_at"?: string
                  }
                  Update: {
                    "client_id"?: string,"completed_at"?: string | null,"contract_version"?: number | null,"contract_version_id"?: string | null,"created_at"?: string,"intake_answers"?: NonNullable<Json>,"intake_submitted_at"?: string | null,"payment_completed_at"?: string | null,"signed_at"?: string | null,"signed_ip"?: unknown,"signed_name"?: string | null,"signed_user_agent"?: string | null,"step"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "onboarding_client_id_fkey"
      columns: ["client_id"]
isOneToOne: true
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "onboarding_contract_version_id_fkey"
      columns: ["contract_version_id"]
isOneToOne: false
      referencedRelation: "contract_versions"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount_cents": number,"client_id": string,"coach_id": string | null,"created_at": string,"currency": string,"description": string | null,"failure_reason": string | null,"hosted_invoice_url": string | null,"id": string,"kind": string,"paid_at": string | null,"period_end": string | null,"period_start": string | null,"plan_id": string | null,"receipt_url": string | null,"status": string,"stripe_charge_id": string | null,"stripe_checkout_session_id": string | null,"stripe_invoice_id": string | null,"stripe_payment_intent_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"client_id": string,"coach_id"?: string | null,"created_at"?: string,"currency"?: string,"description"?: string | null,"failure_reason"?: string | null,"hosted_invoice_url"?: string | null,"id"?: string,"kind": string,"paid_at"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"plan_id"?: string | null,"receipt_url"?: string | null,"status"?: string,"stripe_charge_id"?: string | null,"stripe_checkout_session_id"?: string | null,"stripe_invoice_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number,"client_id"?: string,"coach_id"?: string | null,"created_at"?: string,"currency"?: string,"description"?: string | null,"failure_reason"?: string | null,"hosted_invoice_url"?: string | null,"id"?: string,"kind"?: string,"paid_at"?: string | null,"period_end"?: string | null,"period_start"?: string | null,"plan_id"?: string | null,"receipt_url"?: string | null,"status"?: string,"stripe_charge_id"?: string | null,"stripe_checkout_session_id"?: string | null,"stripe_invoice_id"?: string | null,"stripe_payment_intent_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"plan_templates": {
                  Row: {
                    "amount_cents": number | null,"billing_interval": string | null,"created_at": string,"id": string,"name": string,"owner_id": string,"sessions_included": number | null,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"billing_interval"?: string | null,"created_at"?: string,"id"?: string,"name": string,"owner_id"?: string,"sessions_included"?: number | null,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"billing_interval"?: string | null,"created_at"?: string,"id"?: string,"name"?: string,"owner_id"?: string,"sessions_included"?: number | null,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plan_templates_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "amount_cents": number | null,"billing_interval": string | null,"cancel_at_period_end": boolean,"client_id": string,"created_at": string,"currency": string,"current_period_end": string | null,"first_charge_date": string | null,"id": string,"sessions_included": number | null,"sessions_remaining": number | null,"status": string,"stripe_checkout_session_id": string | null,"stripe_price_id": string | null,"stripe_product_id": string | null,"stripe_subscription_id": string | null,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents"?: number | null,"billing_interval"?: string | null,"cancel_at_period_end"?: boolean,"client_id": string,"created_at"?: string,"currency"?: string,"current_period_end"?: string | null,"first_charge_date"?: string | null,"id"?: string,"sessions_included"?: number | null,"sessions_remaining"?: number | null,"status"?: string,"stripe_checkout_session_id"?: string | null,"stripe_price_id"?: string | null,"stripe_product_id"?: string | null,"stripe_subscription_id"?: string | null,"type": string,"updated_at"?: string
                  }
                  Update: {
                    "amount_cents"?: number | null,"billing_interval"?: string | null,"cancel_at_period_end"?: boolean,"client_id"?: string,"created_at"?: string,"currency"?: string,"current_period_end"?: string | null,"first_charge_date"?: string | null,"id"?: string,"sessions_included"?: number | null,"sessions_remaining"?: number | null,"status"?: string,"stripe_checkout_session_id"?: string | null,"stripe_price_id"?: string | null,"stripe_product_id"?: string | null,"stripe_subscription_id"?: string | null,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "plans_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "coach_id": string | null,"created_at": string,"display_name": string,"email": string,"id": string,"role": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "coach_id"?: string | null,"created_at"?: string,"display_name": string,"email": string,"id": string,"role": string,"updated_at"?: string
                  }
                  Update: {
                    "coach_id"?: string | null,"created_at"?: string,"display_name"?: string,"email"?: string,"id"?: string,"role"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_coach_id_fkey"
      columns: ["coach_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"protocols": {
                  Row: {
                    "active": boolean,"client_id": string,"created_at": string,"dose": string | null,"id": string,"kind": string,"name": string,"notes": string | null,"position": number,"timing": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"client_id": string,"created_at"?: string,"dose"?: string | null,"id"?: string,"kind": string,"name": string,"notes"?: string | null,"position"?: number,"timing"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"client_id"?: string,"created_at"?: string,"dose"?: string | null,"id"?: string,"kind"?: string,"name"?: string,"notes"?: string | null,"position"?: number,"timing"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "protocols_client_id_fkey"
      columns: ["client_id"]
isOneToOne: false
      referencedRelation: "clients"
      referencedColumns: ["id"]
    }
                  ]
                },"staff_allowlist": {
                  Row: {
                    "created_at": string,"display_name": string,"email": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name": string,"email": string,"role": string
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string,"email"?: string,"role"?: string
                  }
                  Relationships: [
                    
                  ]
                },"stripe_events": {
                  Row: {
                    "id": string,"processed_at": string | null,"received_at": string,"type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"processed_at"?: string | null,"received_at"?: string,"type": string
                  }
                  Update: {
                    "id"?: string,"processed_at"?: string | null,"received_at"?: string,"type"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "my_client":
{ Args: Record<PropertyKey, never>; Returns: {
              "checkin_day": number,"coach_name": string,"email": string,"full_name": string,"glide_username": string,"id": string,"plan_type": string,"start_date": string,"status": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
