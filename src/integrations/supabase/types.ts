export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit_events: {
        Row: {
          action: string
          actor_email: string | null
          actor_role: string
          actor_user_id: string | null
          created_at: string
          event_id: string
          new_value: Json | null
          object_id: string
          object_type: string
          old_value: Json | null
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_email?: string | null
          actor_role: string
          actor_user_id?: string | null
          created_at?: string
          event_id?: string
          new_value?: Json | null
          object_id: string
          object_type: string
          old_value?: Json | null
          reason?: string | null
        }
        Update: {
          action?: string
          actor_email?: string | null
          actor_role?: string
          actor_user_id?: string | null
          created_at?: string
          event_id?: string
          new_value?: Json | null
          object_id?: string
          object_type?: string
          old_value?: Json | null
          reason?: string | null
        }
        Relationships: []
      }
      adventure_completions: {
        Row: {
          chain_id: number | null
          completed_at: string
          event_index: number | null
          evidence_key: string
          period_id: string
          quest_id: string
          tx_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chain_id?: number | null
          completed_at?: string
          event_index?: number | null
          evidence_key: string
          period_id: string
          quest_id: string
          tx_hash?: string | null
          user_id: string
        }
        Update: {
          chain_id?: number | null
          completed_at?: string
          event_index?: number | null
          evidence_key?: string
          period_id?: string
          quest_id?: string
          tx_hash?: string | null
          user_id?: string
        }
        Relationships: []
      }
      adventure_config: {
        Row: {
          cooldown_seconds: number
          id: boolean
          preview_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cooldown_seconds?: number
          id?: boolean
          preview_enabled?: boolean
          updated_at?: string
        }
        Update: {
          cooldown_seconds?: number
          id?: boolean
          preview_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      adventure_quiz_challenges: {
        Row: {
          consumed_at: string | null
          created_at: string
          id: string
          period_id: string
          topic: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consumed_at?: string | null
          created_at?: string
          id?: string
          period_id: string
          topic: string
          user_id: string
        }
        Update: {
          consumed_at?: string | null
          created_at?: string
          id?: string
          period_id?: string
          topic?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_action_intents: {
        Row: {
          canonical: NonNullable<Json>
          chain_id: number
          created_at: string
          digest: string
          expires_at: string
          id: string
          intent_type: string
          schema_version: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          canonical: NonNullable<Json>
          chain_id: number
          created_at?: string
          digest: string
          expires_at: string
          id: string
          intent_type: string
          schema_version: string
          user_id: string
        }
        Update: {
          canonical?: NonNullable<Json>
          chain_id?: number
          created_at?: string
          digest?: string
          expires_at?: string
          id?: string
          intent_type?: string
          schema_version?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_missions: {
        Row: {
          completed_at: string | null
          created_at: string
          current_step_id: string | null
          expires_at: string
          goal_text: string
          id: string
          mission: NonNullable<Json>
          schema_version: string
          source_opportunity_id: string | null
          source_opportunity_kind: string | null
          status: string
          template_id: string | null
          template_version: string | null
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          current_step_id?: string | null
          expires_at: string
          goal_text: string
          id: string
          mission: NonNullable<Json>
          schema_version: string
          source_opportunity_id?: string | null
          source_opportunity_kind?: string | null
          status: string
          template_id?: string | null
          template_version?: string | null
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          current_step_id?: string | null
          expires_at?: string
          goal_text?: string
          id?: string
          mission?: NonNullable<Json>
          schema_version?: string
          source_opportunity_id?: string | null
          source_opportunity_kind?: string | null
          status?: string
          template_id?: string | null
          template_version?: string | null
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      ai_opportunity_state: {
        Row: {
          created_at: string
          dismissed_at: string | null
          id: string
          last_seen_at: string | null
          opportunity_key: string
          snoozed_until: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          last_seen_at?: string | null
          opportunity_key: string
          snoozed_until?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          dismissed_at?: string | null
          id?: string
          last_seen_at?: string | null
          opportunity_key?: string
          snoozed_until?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      ai_user_memory: {
        Row: {
          created_at: string
          id: string
          key: string
          origin: string
          promoted: boolean
          scope: string
          updated_at: string
          user_id: string
          value: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          key: string
          origin?: string
          promoted?: boolean
          scope?: string
          updated_at?: string
          user_id: string
          value: string
        }
        Update: {
          created_at?: string
          id?: string
          key?: string
          origin?: string
          promoted?: boolean
          scope?: string
          updated_at?: string
          user_id?: string
          value?: string
        }
        Relationships: []
      }
      app_admins: {
        Row: {
          created_at: string
          disabled: boolean
          email: string
          role: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          disabled?: boolean
          email: string
          role?: string
        }
        Update: {
          created_at?: string
          disabled?: boolean
          email?: string
          role?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      autotrade_control: {
        Row: {
          emergency_paused: boolean
          id: boolean
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          emergency_paused?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          emergency_paused?: boolean
          id?: boolean
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      autotrade_events: {
        Row: {
          actor_email: string | null
          created_at: string
          event: NonNullable<Json>
          id: number
          order_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          actor_email?: string | null
          created_at?: string
          event: NonNullable<Json>
          id?: number
          order_id: string
          version: number
        }
        Update: {
          actor_email?: string | null
          created_at?: string
          event?: NonNullable<Json>
          id?: number
          order_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "autotrade_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "autotrade_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      autotrade_managed_effects: {
        Row: {
          account: string
          actual_out: number | null
          attempt: string
          effect_key: string
          fencing: number
          fingerprint: string
          gas_reservation_wei: number
          nonce: number
          order_id: string
          receipt_block: number | null
          receipt_block_hash: string | null
          signed_raw: string | null
          state: string
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account: string
          actual_out?: number | null
          attempt: string
          effect_key: string
          fencing: number
          fingerprint: string
          gas_reservation_wei: number
          nonce: number
          order_id: string
          receipt_block?: number | null
          receipt_block_hash?: string | null
          signed_raw?: string | null
          state: string
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          account?: string
          actual_out?: number | null
          attempt?: string
          effect_key?: string
          fencing?: number
          fingerprint?: string
          gas_reservation_wei?: number
          nonce?: number
          order_id?: string
          receipt_block?: number | null
          receipt_block_hash?: string | null
          signed_raw?: string | null
          state?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "autotrade_managed_effects_account_fkey"
            columns: ["account"]
            isOneToOne: false
            referencedRelation: "autotrade_trading_accounts"
            referencedColumns: ["address"]
          },
          {
            foreignKeyName: "autotrade_managed_effects_effect_key_fkey"
            columns: ["effect_key"]
            isOneToOne: true
            referencedRelation: "autotrade_managed_intents"
            referencedColumns: ["effect_key"]
          },
          {
            foreignKeyName: "autotrade_managed_effects_effect_key_fkey"
            columns: ["effect_key"]
            isOneToOne: true
            referencedRelation: "autotrade_managed_pending"
            referencedColumns: ["effect_key"]
          },
          {
            foreignKeyName: "autotrade_managed_effects_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "autotrade_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      autotrade_managed_intents: {
        Row: {
          account: string
          approved: boolean
          cap_usdt6: number
          created_at: string
          effect_key: string
          execution_index: number
          expires_at: string
          fingerprint: string
          gas_approved: boolean
          infrastructure_reviewed: boolean
          order_authorized: boolean
          order_id: string
          order_version: number
          request_json: NonNullable<Json>
          security_reviewed: boolean
          total_gas_cap_wei: number
          valuation_at: string | null
          valuation_usdt6_per_bot: number
        }
        ComputedFields: never
        Insert: {
          account: string
          approved?: boolean
          cap_usdt6: number
          created_at?: string
          effect_key: string
          execution_index?: number
          expires_at: string
          fingerprint: string
          gas_approved?: boolean
          infrastructure_reviewed?: boolean
          order_authorized?: boolean
          order_id: string
          order_version: number
          request_json: NonNullable<Json>
          security_reviewed?: boolean
          total_gas_cap_wei: number
          valuation_at?: string | null
          valuation_usdt6_per_bot?: number
        }
        Update: {
          account?: string
          approved?: boolean
          cap_usdt6?: number
          created_at?: string
          effect_key?: string
          execution_index?: number
          expires_at?: string
          fingerprint?: string
          gas_approved?: boolean
          infrastructure_reviewed?: boolean
          order_authorized?: boolean
          order_id?: string
          order_version?: number
          request_json?: NonNullable<Json>
          security_reviewed?: boolean
          total_gas_cap_wei?: number
          valuation_at?: string | null
          valuation_usdt6_per_bot?: number
        }
        Relationships: [
          {
            foreignKeyName: "autotrade_managed_intents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "autotrade_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      autotrade_managed_nonces: {
        Row: {
          account: string
          next_nonce: number
        }
        ComputedFields: never
        Insert: {
          account: string
          next_nonce: number
        }
        Update: {
          account?: string
          next_nonce?: number
        }
        Relationships: [
          {
            foreignKeyName: "autotrade_managed_nonces_account_fkey"
            columns: ["account"]
            isOneToOne: true
            referencedRelation: "autotrade_trading_accounts"
            referencedColumns: ["address"]
          },
        ]
      }
      autotrade_orders: {
        Row: {
          created_at: string
          created_by_email: string
          id: string
          last_decision: Json | null
          mode: string
          order_json: NonNullable<Json>
          pair: string
          state: string
          updated_at: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by_email: string
          id?: string
          last_decision?: Json | null
          mode: string
          order_json: NonNullable<Json>
          pair: string
          state: string
          updated_at?: string
          version?: number
        }
        Update: {
          created_at?: string
          created_by_email?: string
          id?: string
          last_decision?: Json | null
          mode?: string
          order_json?: NonNullable<Json>
          pair?: string
          state?: string
          updated_at?: string
          version?: number
        }
        Relationships: []
      }
      autotrade_outbox: {
        Row: {
          account: string
          call_json: Json | null
          chain_id: number
          created_at: string
          fencing: number | null
          idempotency_key: string
          mined_block: number | null
          mined_hash: string | null
          nonce: number
          order_id: string
          parent_key: string
          side: string
          signed_raw: string | null
          state: string
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account: string
          call_json?: Json | null
          chain_id: number
          created_at?: string
          fencing?: number | null
          idempotency_key: string
          mined_block?: number | null
          mined_hash?: string | null
          nonce: number
          order_id: string
          parent_key: string
          side: string
          signed_raw?: string | null
          state: string
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          account?: string
          call_json?: Json | null
          chain_id?: number
          created_at?: string
          fencing?: number | null
          idempotency_key?: string
          mined_block?: number | null
          mined_hash?: string | null
          nonce?: number
          order_id?: string
          parent_key?: string
          side?: string
          signed_raw?: string | null
          state?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "autotrade_outbox_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "autotrade_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      autotrade_trading_accounts: {
        Row: {
          address: string
          chain_id: number
          created_at: string
          status: string
        }
        ComputedFields: never
        Insert: {
          address: string
          chain_id: number
          created_at?: string
          status?: string
        }
        Update: {
          address?: string
          chain_id?: number
          created_at?: string
          status?: string
        }
        Relationships: []
      }
      autotrade_worker_lease: {
        Row: {
          fencing: number
          heartbeat_at: string | null
          holder: string | null
          last_block: number | null
          last_error: string | null
          lease_until: string
          name: string
        }
        ComputedFields: never
        Insert: {
          fencing?: number
          heartbeat_at?: string | null
          holder?: string | null
          last_block?: number | null
          last_error?: string | null
          lease_until?: string
          name: string
        }
        Update: {
          fencing?: number
          heartbeat_at?: string | null
          holder?: string | null
          last_block?: number | null
          last_error?: string | null
          lease_until?: string
          name?: string
        }
        Relationships: []
      }
      autotrade_worker_metrics: {
        Row: {
          block: number | null
          block_time: string | null
          consensus: string | null
          decided_at: string
          fencing: number | null
          holder: string | null
          id: number
          latency_ms: number | null
          orders: number | null
          skipped_blocks: number | null
        }
        ComputedFields: never
        Insert: {
          block?: number | null
          block_time?: string | null
          consensus?: string | null
          decided_at?: string
          fencing?: number | null
          holder?: string | null
          id?: number
          latency_ms?: number | null
          orders?: number | null
          skipped_blocks?: number | null
        }
        Update: {
          block?: number | null
          block_time?: string | null
          consensus?: string | null
          decided_at?: string
          fencing?: number | null
          holder?: string | null
          id?: number
          latency_ms?: number | null
          orders?: number | null
          skipped_blocks?: number | null
        }
        Relationships: []
      }
      banner_events: {
        Row: {
          created_at: string
          id: string
          kind: string
          slide_id: string
          surface: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          slide_id: string
          surface: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          slide_id?: string
          surface?: string
        }
        Relationships: []
      }
      campaign_completion_activities: {
        Row: {
          activity_id: string
          campaign_id: string
          completion_id: string
          created_at: string
          task_id: string
          user_wallet: string
        }
        ComputedFields: never
        Insert: {
          activity_id: string
          campaign_id: string
          completion_id: string
          created_at?: string
          task_id: string
          user_wallet: string
        }
        Update: {
          activity_id?: string
          campaign_id?: string
          completion_id?: string
          created_at?: string
          task_id?: string
          user_wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_completion_activitie_completion_id_campaign_id_ta_fkey"
            columns: ["completion_id", "campaign_id", "task_id", "user_wallet"]
            isOneToOne: false
            referencedRelation: "campaign_completions"
            referencedColumns: [
              "completion_id",
              "campaign_id",
              "task_id",
              "user_wallet",
            ]
          },
        ]
      }
      campaign_completions: {
        Row: {
          campaign_id: string
          completed_at: string
          completion_id: string
          created_at: string
          points: number
          task_id: string
          user_wallet: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          completed_at?: string
          completion_id: string
          created_at?: string
          points: number
          task_id: string
          user_wallet: string
        }
        Update: {
          campaign_id?: string
          completed_at?: string
          completion_id?: string
          created_at?: string
          points?: number
          task_id?: string
          user_wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_completions_campaign_id_task_id_fkey"
            columns: ["campaign_id", "task_id"]
            isOneToOne: false
            referencedRelation: "campaign_tasks"
            referencedColumns: ["campaign_id", "task_id"]
          },
        ]
      }
      campaign_points_ledger: {
        Row: {
          campaign_id: string
          completion_id: string
          created_at: string
          ledger_id: string
          points_delta: number
          reason: string
          task_id: string
          user_wallet: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          completion_id: string
          created_at?: string
          ledger_id?: string
          points_delta: number
          reason?: string
          task_id: string
          user_wallet: string
        }
        Update: {
          campaign_id?: string
          completion_id?: string
          created_at?: string
          ledger_id?: string
          points_delta?: number
          reason?: string
          task_id?: string
          user_wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_points_ledger_completion_id_campaign_id_task_id_u_fkey"
            columns: ["completion_id", "campaign_id", "task_id", "user_wallet"]
            isOneToOne: false
            referencedRelation: "campaign_completions"
            referencedColumns: [
              "completion_id",
              "campaign_id",
              "task_id",
              "user_wallet",
            ]
          },
        ]
      }
      campaign_review_events: {
        Row: {
          action: string
          actor_role: string
          actor_user_id: string | null
          campaign_id: string
          created_at: string
          event_id: string
          from_state:
            | Database["public"]["Enums"]["campaign_review_state"]
            | null
          note: string | null
          organization_id: string
          revision: number
          to_state: Database["public"]["Enums"]["campaign_review_state"] | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_role: string
          actor_user_id?: string | null
          campaign_id: string
          created_at?: string
          event_id?: string
          from_state?:
            | Database["public"]["Enums"]["campaign_review_state"]
            | null
          note?: string | null
          organization_id: string
          revision?: number
          to_state?: Database["public"]["Enums"]["campaign_review_state"] | null
        }
        Update: {
          action?: string
          actor_role?: string
          actor_user_id?: string | null
          campaign_id?: string
          created_at?: string
          event_id?: string
          from_state?:
            | Database["public"]["Enums"]["campaign_review_state"]
            | null
          note?: string | null
          organization_id?: string
          revision?: number
          to_state?: Database["public"]["Enums"]["campaign_review_state"] | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_review_events_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "campaign_review_events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "partner_organizations"
            referencedColumns: ["org_id"]
          },
        ]
      }
      campaign_submission_revisions: {
        Row: {
          campaign_id: string
          fingerprint: string
          organization_id: string
          published_at: string | null
          review_note: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          revision_id: string
          snapshot: NonNullable<Json>
          status: string
          submitted_at: string
          submitted_by: string | null
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          fingerprint: string
          organization_id: string
          published_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision: number
          revision_id?: string
          snapshot: NonNullable<Json>
          status?: string
          submitted_at?: string
          submitted_by?: string | null
        }
        Update: {
          campaign_id?: string
          fingerprint?: string
          organization_id?: string
          published_at?: string | null
          review_note?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          revision_id?: string
          snapshot?: NonNullable<Json>
          status?: string
          submitted_at?: string
          submitted_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_submission_revisions_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["campaign_id"]
          },
          {
            foreignKeyName: "campaign_submission_revisions_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "partner_organizations"
            referencedColumns: ["org_id"]
          },
        ]
      }
      campaign_tasks: {
        Row: {
          campaign_id: string
          completion_limit_per_wallet: number
          created_at: string
          description: string | null
          points: number
          required_count: number
          rules: NonNullable<Json>
          sort_order: number
          task_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          completion_limit_per_wallet?: number
          created_at?: string
          description?: string | null
          points: number
          required_count: number
          rules?: NonNullable<Json>
          sort_order?: number
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          completion_limit_per_wallet?: number
          created_at?: string
          description?: string | null
          points?: number
          required_count?: number
          rules?: NonNullable<Json>
          sort_order?: number
          task_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaign_tasks_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["campaign_id"]
          },
        ]
      }
      campaigns: {
        Row: {
          campaign_id: string
          created_at: string
          created_by: string | null
          description: string | null
          ends_at: string
          metadata: NonNullable<Json>
          name: string
          organization_id: string
          pts_budget: number
          published_revision: number | null
          published_revision_id: string | null
          review_note: string | null
          review_state: Database["public"]["Enums"]["campaign_review_state"]
          reviewed_at: string | null
          reviewed_by: string | null
          revision: number
          reward_type: Database["public"]["Enums"]["campaign_reward_type"]
          slug: string
          starts_at: string
          status: string
          submitted_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          campaign_id: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at: string
          metadata?: NonNullable<Json>
          name: string
          organization_id?: string
          pts_budget?: number
          published_revision?: number | null
          published_revision_id?: string | null
          review_note?: string | null
          review_state?: Database["public"]["Enums"]["campaign_review_state"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          reward_type?: Database["public"]["Enums"]["campaign_reward_type"]
          slug: string
          starts_at: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Update: {
          campaign_id?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          ends_at?: string
          metadata?: NonNullable<Json>
          name?: string
          organization_id?: string
          pts_budget?: number
          published_revision?: number | null
          published_revision_id?: string | null
          review_note?: string | null
          review_state?: Database["public"]["Enums"]["campaign_review_state"]
          reviewed_at?: string | null
          reviewed_by?: string | null
          revision?: number
          reward_type?: Database["public"]["Enums"]["campaign_reward_type"]
          slug?: string
          starts_at?: string
          status?: string
          submitted_at?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "campaigns_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "partner_organizations"
            referencedColumns: ["org_id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      flow_points_ledger: {
        Row: {
          activity_key: string | null
          base_points: number
          chain_id: number | null
          created_at: string
          day_key: string | null
          funding_state: string
          id: string
          metadata: Json | null
          points: number
          policy_version: string
          program_id: string | null
          provenance_state: string
          reason: string
          referrer_id: string | null
          reservation_id: string | null
          source_log_index: number | null
          tx_hash: string | null
          user_id: string
          verified_activity_id: string | null
          verified_usd: number | null
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          activity_key?: string | null
          base_points?: number
          chain_id?: number | null
          created_at?: string
          day_key?: string | null
          funding_state?: string
          id?: string
          metadata?: Json | null
          points?: number
          policy_version?: string
          program_id?: string | null
          provenance_state?: string
          reason: string
          referrer_id?: string | null
          reservation_id?: string | null
          source_log_index?: number | null
          tx_hash?: string | null
          user_id: string
          verified_activity_id?: string | null
          verified_usd?: number | null
          wallet_address?: string | null
        }
        Update: {
          activity_key?: string | null
          base_points?: number
          chain_id?: number | null
          created_at?: string
          day_key?: string | null
          funding_state?: string
          id?: string
          metadata?: Json | null
          points?: number
          policy_version?: string
          program_id?: string | null
          provenance_state?: string
          reason?: string
          referrer_id?: string | null
          reservation_id?: string | null
          source_log_index?: number | null
          tx_hash?: string | null
          user_id?: string
          verified_activity_id?: string | null
          verified_usd?: number | null
          wallet_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flow_points_ledger_verified_activity_id_fkey"
            columns: ["verified_activity_id"]
            isOneToOne: false
            referencedRelation: "verified_activities"
            referencedColumns: ["activity_id"]
          },
        ]
      }
      identity_pairs: {
        Row: {
          bound_at: string
          current_wallet: string
          email: string
          original_wallet: string
          recovery_used: boolean
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bound_at?: string
          current_wallet: string
          email: string
          original_wallet: string
          recovery_used?: boolean
          user_id: string
        }
        Update: {
          bound_at?: string
          current_wallet?: string
          email?: string
          original_wallet?: string
          recovery_used?: boolean
          user_id?: string
        }
        Relationships: []
      }
      identity_recovery_grants: {
        Row: {
          actor_id: string
          consumed_at: string | null
          created_at: string
          expires_at: string
          ownership_evidence: string
          reason: string
          revoked_at: string | null
          target_wallet: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          ownership_evidence: string
          reason: string
          revoked_at?: string | null
          target_wallet: string
          user_id: string
        }
        Update: {
          actor_id?: string
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          ownership_evidence?: string
          reason?: string
          revoked_at?: string | null
          target_wallet?: string
          user_id?: string
        }
        Relationships: []
      }
      identity_review_cases: {
        Row: {
          category: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category: string
          created_at?: string
          user_id: string
        }
        Update: {
          category?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      identity_wallet_history: {
        Row: {
          created_at: string
          user_id: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
          wallet: string
        }
        Update: {
          created_at?: string
          user_id?: string
          wallet?: string
        }
        Relationships: []
      }
      legacy_carryover_budgets: {
        Row: {
          actor_user_id: string
          approved_at: string
          evidence: NonNullable<Json>
          goodwill_points: number
          snapshot_id: string
          verified_points: number
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          approved_at?: string
          evidence: NonNullable<Json>
          goodwill_points: number
          snapshot_id: string
          verified_points: number
        }
        Update: {
          actor_user_id?: string
          approved_at?: string
          evidence?: NonNullable<Json>
          goodwill_points?: number
          snapshot_id?: string
          verified_points?: number
        }
        Relationships: [
          {
            foreignKeyName: "legacy_carryover_budgets_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: true
            referencedRelation: "legacy_carryover_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_carryover_items: {
        Row: {
          economic_id: string
          ledger_id: string
          points: number
          snapshot_id: string
          source: string
          user_id: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          economic_id: string
          ledger_id: string
          points: number
          snapshot_id: string
          source: string
          user_id: string
          wallet: string
        }
        Update: {
          economic_id?: string
          ledger_id?: string
          points?: number
          snapshot_id?: string
          source?: string
          user_id?: string
          wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "legacy_carryover_items_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: false
            referencedRelation: "flow_points_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "legacy_carryover_items_snapshot_id_fkey"
            columns: ["snapshot_id"]
            isOneToOne: false
            referencedRelation: "legacy_carryover_snapshots"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_carryover_snapshots: {
        Row: {
          backing_evidence: Json | null
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_free_wei: number | null
          confirmed_wallet: string | null
          created_at: string
          goodwill_budget_points: number | null
          goodwill_points: number
          id: string
          policy: string
          snapshot_hash: string
          state_hash: string | null
          status: string
          summary: NonNullable<Json>
          verified_points: number
          wallets: number
        }
        ComputedFields: never
        Insert: {
          backing_evidence?: Json | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_free_wei?: number | null
          confirmed_wallet?: string | null
          created_at?: string
          goodwill_budget_points?: number | null
          goodwill_points: number
          id?: string
          policy?: string
          snapshot_hash: string
          state_hash?: string | null
          status?: string
          summary: NonNullable<Json>
          verified_points: number
          wallets: number
        }
        Update: {
          backing_evidence?: Json | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_free_wei?: number | null
          confirmed_wallet?: string | null
          created_at?: string
          goodwill_budget_points?: number | null
          goodwill_points?: number
          id?: string
          policy?: string
          snapshot_hash?: string
          state_hash?: string | null
          status?: string
          summary?: NonNullable<Json>
          verified_points?: number
          wallets?: number
        }
        Relationships: []
      }
      liquidity_gap_observations: {
        Row: {
          dex_preference: string
          dexes_checked: string[]
          direct_pool_found: boolean | null
          id: string
          missing_connection: string | null
          multihop_found: boolean | null
          network: number
          observed_at: string
          session_hash: string | null
          token_in: string
          token_out: string
        }
        ComputedFields: never
        Insert: {
          dex_preference: string
          dexes_checked?: string[]
          direct_pool_found?: boolean | null
          id?: string
          missing_connection?: string | null
          multihop_found?: boolean | null
          network: number
          observed_at?: string
          session_hash?: string | null
          token_in: string
          token_out: string
        }
        Update: {
          dex_preference?: string
          dexes_checked?: string[]
          direct_pool_found?: boolean | null
          id?: string
          missing_connection?: string | null
          multihop_found?: boolean | null
          network?: number
          observed_at?: string
          session_hash?: string | null
          token_in?: string
          token_out?: string
        }
        Relationships: []
      }
      mainnet_release_decisions: {
        Row: {
          action: string
          approved_at: string
          approved_by_email: string
          approved_by_user: string | null
          approved_value: Json | null
          candidate_digest: string
          created_at: string
          decision_hash: string | null
          decision_id: string
          decision_version: string
          id: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          approved_at?: string
          approved_by_email: string
          approved_by_user?: string | null
          approved_value?: Json | null
          candidate_digest: string
          created_at?: string
          decision_hash?: string | null
          decision_id: string
          decision_version: string
          id?: string
          note?: string | null
        }
        Update: {
          action?: string
          approved_at?: string
          approved_by_email?: string
          approved_by_user?: string | null
          approved_value?: Json | null
          candidate_digest?: string
          created_at?: string
          decision_hash?: string | null
          decision_id?: string
          decision_version?: string
          id?: string
          note?: string | null
        }
        Relationships: []
      }
      partner_org_members: {
        Row: {
          created_at: string
          org_id: string
          role: Database["public"]["Enums"]["partner_member_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          org_id: string
          role?: Database["public"]["Enums"]["partner_member_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          org_id?: string
          role?: Database["public"]["Enums"]["partner_member_role"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partner_org_members_org_id_fkey"
            columns: ["org_id"]
            isOneToOne: false
            referencedRelation: "partner_organizations"
            referencedColumns: ["org_id"]
          },
        ]
      }
      partner_organizations: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          is_system: boolean
          name: string
          org_id: string
          risk_notes: string | null
          slug: string
          status: Database["public"]["Enums"]["partner_org_status"]
          updated_at: string
          website: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          is_system?: boolean
          name: string
          org_id?: string
          risk_notes?: string | null
          slug: string
          status?: Database["public"]["Enums"]["partner_org_status"]
          updated_at?: string
          website?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          is_system?: boolean
          name?: string
          org_id?: string
          risk_notes?: string | null
          slug?: string
          status?: Database["public"]["Enums"]["partner_org_status"]
          updated_at?: string
          website?: string | null
        }
        Relationships: []
      }
      product_events: {
        Row: {
          area: string
          device_category: string
          error_kind: string | null
          event_name: string
          id: string
          network: number | null
          occurred_at: string
          session_hash: string | null
        }
        ComputedFields: never
        Insert: {
          area: string
          device_category?: string
          error_kind?: string | null
          event_name: string
          id?: string
          network?: number | null
          occurred_at?: string
          session_hash?: string | null
        }
        Update: {
          area?: string
          device_category?: string
          error_kind?: string | null
          event_name?: string
          id?: string
          network?: number | null
          occurred_at?: string
          session_hash?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          binding_changes_count: number
          claimed_tokens: number
          created_at: string
          email: string
          flow_points: number
          id: string
          last_binding_change: string | null
          points_referral_activity: number
          points_referral_signup: number
          points_self: number
          referral_code: string | null
          referred_by: string | null
          total_swap_volume_usd: number
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          binding_changes_count?: number
          claimed_tokens?: number
          created_at?: string
          email?: string
          flow_points?: number
          id: string
          last_binding_change?: string | null
          points_referral_activity?: number
          points_referral_signup?: number
          points_self?: number
          referral_code?: string | null
          referred_by?: string | null
          total_swap_volume_usd?: number
          wallet_address?: string | null
        }
        Update: {
          binding_changes_count?: number
          claimed_tokens?: number
          created_at?: string
          email?: string
          flow_points?: number
          id?: string
          last_binding_change?: string | null
          points_referral_activity?: number
          points_referral_signup?: number
          points_self?: number
          referral_code?: string | null
          referred_by?: string | null
          total_swap_volume_usd?: number
          wallet_address?: string | null
        }
        Relationships: []
      }
      promotion_revisions: {
        Row: {
          actor_id: string
          created_at: string
          id: string
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          actor_id: string
          created_at?: string
          id?: string
          value: NonNullable<Json>
        }
        Update: {
          actor_id?: string
          created_at?: string
          id?: string
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      proposal_votes: {
        Row: {
          created_at: string
          proposal_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          proposal_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          proposal_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "proposal_votes_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "proposals"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "proposal_votes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      proposals: {
        Row: {
          author: string
          category: string
          created_at: string
          id: string
          text: string
          votes: number
        }
        ComputedFields: never
        Insert: {
          author?: string
          category: string
          created_at?: string
          id: string
          text: string
          votes?: number
        }
        Update: {
          author?: string
          category?: string
          created_at?: string
          id?: string
          text?: string
          votes?: number
        }
        Relationships: []
      }
      referral_attribution_events: {
        Row: {
          created_at: string
          id: string
          outcome: string
          proof: string | null
          reason: string | null
          referrer_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          outcome: string
          proof?: string | null
          reason?: string | null
          referrer_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          outcome?: string
          proof?: string | null
          reason?: string | null
          referrer_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      referral_attributions: {
        Row: {
          attributed_at: string
          proof: string
          referral_code: string
          referrer_id: string
          source: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attributed_at?: string
          proof: string
          referral_code: string
          referrer_id: string
          source?: string
          user_id: string
        }
        Update: {
          attributed_at?: string
          proof?: string
          referral_code?: string
          referrer_id?: string
          source?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_milestone_awards: {
        Row: {
          created_at: string
          id: string
          milestone: string
          month_key: string
          points: number
          policy_version: string
          referee_id: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          milestone: string
          month_key: string
          points?: number
          policy_version?: string
          referee_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          milestone?: string
          month_key?: string
          points?: number
          policy_version?: string
          referee_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      reward_auto_approval_config: {
        Row: {
          acceptance_confirmed: boolean
          daily_budget_flow: number
          enabled: boolean
          enabled_programs: string[]
          id: number
          per_wallet_daily_cap: number
          policy_revision: number
          suspended: boolean
          updated_at: string
          updated_by: string | null
          updated_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          acceptance_confirmed?: boolean
          daily_budget_flow?: number
          enabled?: boolean
          enabled_programs?: string[]
          id?: number
          per_wallet_daily_cap?: number
          policy_revision?: number
          suspended?: boolean
          updated_at?: string
          updated_by?: string | null
          updated_by_email?: string | null
        }
        Update: {
          acceptance_confirmed?: boolean
          daily_budget_flow?: number
          enabled?: boolean
          enabled_programs?: string[]
          id?: number
          per_wallet_daily_cap?: number
          policy_revision?: number
          suspended?: boolean
          updated_at?: string
          updated_by?: string | null
          updated_by_email?: string | null
        }
        Relationships: []
      }
      reward_automation_policy: {
        Row: {
          auto_funding_enabled: boolean
          daily_cap: number
          per_run_cap: number
          program_id: string
          suspended: boolean
          updated_at: string
          updated_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          auto_funding_enabled?: boolean
          daily_cap?: number
          per_run_cap?: number
          program_id: string
          suspended?: boolean
          updated_at?: string
          updated_by_email?: string | null
        }
        Update: {
          auto_funding_enabled?: boolean
          daily_cap?: number
          per_run_cap?: number
          program_id?: string
          suspended?: boolean
          updated_at?: string
          updated_by_email?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_automation_policy_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: true
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_award_destinations: {
        Row: {
          created_at: string
          cutover_at: string
          destination: string
          economic_award_id: string
          ledger_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          cutover_at: string
          destination: string
          economic_award_id: string
          ledger_id: string
        }
        Update: {
          created_at?: string
          cutover_at?: string
          destination?: string
          economic_award_id?: string
          ledger_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_award_destinations_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: true
            referencedRelation: "flow_points_ledger"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_budget_adjustments: {
        Row: {
          approved_by: string | null
          approved_by_email: string | null
          block_number: number | null
          committed_points: number
          created_at: string
          id: string
          new_budget: number
          note: string | null
          onchain_budget_required: number
          previous_budget: number
          program_id: string
          proposed_by: string
          proposed_by_email: string
          status: string
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          approved_by_email?: string | null
          block_number?: number | null
          committed_points: number
          created_at?: string
          id?: string
          new_budget: number
          note?: string | null
          onchain_budget_required: number
          previous_budget: number
          program_id: string
          proposed_by: string
          proposed_by_email: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          approved_by?: string | null
          approved_by_email?: string | null
          block_number?: number | null
          committed_points?: number
          created_at?: string
          id?: string
          new_budget?: number
          note?: string | null
          onchain_budget_required?: number
          previous_budget?: number
          program_id?: string
          proposed_by?: string
          proposed_by_email?: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_budget_adjustments_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_budget_events: {
        Row: {
          actor_email: string
          created_at: string
          delta_points: number
          event_id: string
          program_id: string
          reason: string
        }
        ComputedFields: never
        Insert: {
          actor_email: string
          created_at?: string
          delta_points: number
          event_id?: string
          program_id: string
          reason: string
        }
        Update: {
          actor_email?: string
          created_at?: string
          delta_points?: number
          event_id?: string
          program_id?: string
          reason?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_budget_events_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_budgets: {
        Row: {
          funding_verified: boolean
          program_id: string
          reserved_points: number
          status: string
          total_points: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          funding_verified?: boolean
          program_id: string
          reserved_points?: number
          status?: string
          total_points?: number
          updated_at?: string
        }
        Update: {
          funding_verified?: boolean
          program_id?: string
          reserved_points?: number
          status?: string
          total_points?: number
          updated_at?: string
        }
        Relationships: []
      }
      reward_economic_award_allocations: {
        Row: {
          created_at: string
          destination: string
          economic_award_id: string
          ledger_id: string
          legacy_evidence: Json | null
          points: number
          program_id: string
          user_id: string
          vault_batch_id: string | null
          wallet: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          destination: string
          economic_award_id: string
          ledger_id: string
          legacy_evidence?: Json | null
          points: number
          program_id: string
          user_id: string
          vault_batch_id?: string | null
          wallet: string
        }
        Update: {
          created_at?: string
          destination?: string
          economic_award_id?: string
          ledger_id?: string
          legacy_evidence?: Json | null
          points?: number
          program_id?: string
          user_id?: string
          vault_batch_id?: string | null
          wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_economic_award_allocations_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: true
            referencedRelation: "flow_points_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_economic_award_allocations_vault_batch_id_fkey"
            columns: ["vault_batch_id"]
            isOneToOne: false
            referencedRelation: "reward_vault_v2_batches"
            referencedColumns: ["batch_id"]
          },
        ]
      }
      reward_evidence_groups: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          id: string
          ledger_ids: string[]
          points: number
          policy_id: string
          proposed_by: string
          proposed_by_email: string
          rationale: string
          status: string
          uncertainty: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          ledger_ids: string[]
          points: number
          policy_id?: string
          proposed_by: string
          proposed_by_email: string
          rationale: string
          status?: string
          uncertainty: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          id?: string
          ledger_ids?: string[]
          points?: number
          policy_id?: string
          proposed_by?: string
          proposed_by_email?: string
          rationale?: string
          status?: string
          uncertainty?: string
        }
        Relationships: []
      }
      reward_evidence_reviews: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_by_email: string | null
          decision_note: string | null
          group_id: string | null
          id: string
          ledger_id: string
          onchain_evidence: NonNullable<Json>
          points: number
          policy_id: string
          price_evidence: NonNullable<Json>
          proposed_by: string
          proposed_by_email: string
          rationale: string
          status: string
          uncertainty: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_email?: string | null
          decision_note?: string | null
          group_id?: string | null
          id?: string
          ledger_id: string
          onchain_evidence: NonNullable<Json>
          points: number
          policy_id?: string
          price_evidence?: NonNullable<Json>
          proposed_by: string
          proposed_by_email: string
          rationale: string
          status?: string
          uncertainty: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_email?: string | null
          decision_note?: string | null
          group_id?: string | null
          id?: string
          ledger_id?: string
          onchain_evidence?: NonNullable<Json>
          points?: number
          policy_id?: string
          price_evidence?: NonNullable<Json>
          proposed_by?: string
          proposed_by_email?: string
          rationale?: string
          status?: string
          uncertainty?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_evidence_reviews_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "reward_evidence_groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_evidence_reviews_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: false
            referencedRelation: "flow_points_ledger"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_funding_snapshots: {
        Row: {
          account_count: number
          approved_at: string | null
          approved_by: string | null
          approved_by_email: string | null
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_by_email: string | null
          created_at: string
          evidence: NonNullable<Json>
          id: string
          ledger_ids: string[]
          note: string | null
          program_id: string
          proposed_by: string | null
          proposed_by_email: string
          result: Json | null
          row_count: number
          snapshot_hash: string
          status: string
          total_points: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          account_count: number
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          ledger_ids: string[]
          note?: string | null
          program_id: string
          proposed_by?: string | null
          proposed_by_email: string
          result?: Json | null
          row_count: number
          snapshot_hash: string
          status?: string
          total_points: number
          updated_at?: string
        }
        Update: {
          account_count?: number
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          created_at?: string
          evidence?: NonNullable<Json>
          id?: string
          ledger_ids?: string[]
          note?: string | null
          program_id?: string
          proposed_by?: string | null
          proposed_by_email?: string
          result?: Json | null
          row_count?: number
          snapshot_hash?: string
          status?: string
          total_points?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_funding_snapshots_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_ops_exceptions: {
        Row: {
          corrective_action: string | null
          created_at: string
          dedupe_key: string
          detail: string
          id: string
          kind: string
          resolved_at: string | null
          resolved_by_email: string | null
          severity: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          corrective_action?: string | null
          created_at?: string
          dedupe_key: string
          detail: string
          id?: string
          kind: string
          resolved_at?: string | null
          resolved_by_email?: string | null
          severity?: string
          status?: string
          updated_at?: string
        }
        Update: {
          corrective_action?: string | null
          created_at?: string
          dedupe_key?: string
          detail?: string
          id?: string
          kind?: string
          resolved_at?: string | null
          resolved_by_email?: string | null
          severity?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      reward_ops_runs: {
        Row: {
          id: string
          ran_at: string
          source: string
          summary: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          id?: string
          ran_at?: string
          source: string
          summary: NonNullable<Json>
        }
        Update: {
          id?: string
          ran_at?: string
          source?: string
          summary?: NonNullable<Json>
        }
        Relationships: []
      }
      reward_payout_approvals: {
        Row: {
          already_settled_points: number
          auto_approved: boolean
          available_points: number
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_by_email: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decided_by_email: string | null
          decision_note: string | null
          evidence: NonNullable<Json>
          evidence_hash: string
          funded_points: number
          id: string
          linked_at: string | null
          linked_epoch_id: number | null
          points: number
          program_breakdown: NonNullable<Json>
          proposed_by: string
          proposed_by_email: string
          publication_tx_hash: string | null
          settlement_batch_id: string | null
          status: string
          updated_at: string
          user_id: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          already_settled_points: number
          auto_approved?: boolean
          available_points: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_email?: string | null
          decision_note?: string | null
          evidence: NonNullable<Json>
          evidence_hash: string
          funded_points: number
          id?: string
          linked_at?: string | null
          linked_epoch_id?: number | null
          points: number
          program_breakdown?: NonNullable<Json>
          proposed_by: string
          proposed_by_email: string
          publication_tx_hash?: string | null
          settlement_batch_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
          wallet: string
        }
        Update: {
          already_settled_points?: number
          auto_approved?: boolean
          available_points?: number
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decided_by_email?: string | null
          decision_note?: string | null
          evidence?: NonNullable<Json>
          evidence_hash?: string
          funded_points?: number
          id?: string
          linked_at?: string | null
          linked_epoch_id?: number | null
          points?: number
          program_breakdown?: NonNullable<Json>
          proposed_by?: string
          proposed_by_email?: string
          publication_tx_hash?: string | null
          settlement_batch_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          wallet?: string
        }
        Relationships: []
      }
      reward_processing_events: {
        Row: {
          chain_id: number | null
          detail: string | null
          id: string
          occurred_at: string
          outcome: string
          stage: string
          tx_hash: string | null
        }
        ComputedFields: never
        Insert: {
          chain_id?: number | null
          detail?: string | null
          id?: string
          occurred_at?: string
          outcome: string
          stage: string
          tx_hash?: string | null
        }
        Update: {
          chain_id?: number | null
          detail?: string | null
          id?: string
          occurred_at?: string
          outcome?: string
          stage?: string
          tx_hash?: string | null
        }
        Relationships: []
      }
      reward_program_backings: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          approved_by_email: string | null
          authorized_points: number
          backing_hash: string
          chain_id: number
          code_hash: string
          confirmed_at: string | null
          confirmed_by: string | null
          confirmed_by_email: string | null
          confirmed_chain: Json | null
          contract_address: string
          created_at: string
          destination: string
          id: string
          ledger_ids: string[]
          note: string | null
          prior_funding_verified: boolean
          prior_reserved_points: number
          program_ceiling_points: number
          program_id: string
          proposed_by: string
          proposed_by_email: string
          proposed_chain: NonNullable<Json>
          row_count: number
          status: string
          updated_at: string
          wallet_count: number
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          authorized_points: number
          backing_hash: string
          chain_id?: number
          code_hash: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          confirmed_chain?: Json | null
          contract_address: string
          created_at?: string
          destination?: string
          id?: string
          ledger_ids: string[]
          note?: string | null
          prior_funding_verified: boolean
          prior_reserved_points: number
          program_ceiling_points: number
          program_id: string
          proposed_by: string
          proposed_by_email: string
          proposed_chain: NonNullable<Json>
          row_count: number
          status?: string
          updated_at?: string
          wallet_count: number
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          approved_by_email?: string | null
          authorized_points?: number
          backing_hash?: string
          chain_id?: number
          code_hash?: string
          confirmed_at?: string | null
          confirmed_by?: string | null
          confirmed_by_email?: string | null
          confirmed_chain?: Json | null
          contract_address?: string
          created_at?: string
          destination?: string
          id?: string
          ledger_ids?: string[]
          note?: string | null
          prior_funding_verified?: boolean
          prior_reserved_points?: number
          program_ceiling_points?: number
          program_id?: string
          proposed_by?: string
          proposed_by_email?: string
          proposed_chain?: NonNullable<Json>
          row_count?: number
          status?: string
          updated_at?: string
          wallet_count?: number
        }
        Relationships: [
          {
            foreignKeyName: "reward_program_backings_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_publish_attempts: {
        Row: {
          batch_id: string
          block_hash: string | null
          block_number: number | null
          chain_id: number
          created_at: string
          distributor: string
          epoch_id: number
          expected_calldata: string | null
          fingerprint: string
          id: string
          operation_id: string
          operator_id: string
          phase: string
          retry_history: NonNullable<Json>
          retry_safe: boolean
          root: string
          sender: string | null
          sender_nonce: number | null
          start_block: number | null
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          block_hash?: string | null
          block_number?: number | null
          chain_id?: number
          created_at?: string
          distributor: string
          epoch_id: number
          expected_calldata?: string | null
          fingerprint: string
          id?: string
          operation_id?: string
          operator_id: string
          phase?: string
          retry_history?: NonNullable<Json>
          retry_safe?: boolean
          root: string
          sender?: string | null
          sender_nonce?: number | null
          start_block?: number | null
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          batch_id?: string
          block_hash?: string | null
          block_number?: number | null
          chain_id?: number
          created_at?: string
          distributor?: string
          epoch_id?: number
          expected_calldata?: string | null
          fingerprint?: string
          id?: string
          operation_id?: string
          operator_id?: string
          phase?: string
          retry_history?: NonNullable<Json>
          retry_safe?: boolean
          root?: string
          sender?: string | null
          sender_nonce?: number | null
          start_block?: number | null
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_publish_attempts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "reward_settlement_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_reservations: {
        Row: {
          created_at: string
          ledger_id: string
          points: number
          program_id: string
          reservation_id: string
          user_id: string
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ledger_id: string
          points: number
          program_id: string
          reservation_id?: string
          user_id: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          ledger_id?: string
          points?: number
          program_id?: string
          reservation_id?: string
          user_id?: string
          wallet_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "reward_reservations_ledger_id_fkey"
            columns: ["ledger_id"]
            isOneToOne: true
            referencedRelation: "flow_points_ledger"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reward_reservations_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "reward_budgets"
            referencedColumns: ["program_id"]
          },
        ]
      }
      reward_retired_drafts: {
        Row: {
          batch_id: string
          evidence_hash: string
          reason: string
          retired_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          evidence_hash: string
          reason: string
          retired_at?: string
        }
        Update: {
          batch_id?: string
          evidence_hash?: string
          reason?: string
          retired_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_retired_drafts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: true
            referencedRelation: "reward_settlement_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_schedule_renewals: {
        Row: {
          approved_at: string | null
          approved_by: string | null
          batch_id: string
          claim_end: number
          claim_start: number
          created_at: string
          evidence_hash: string
          fingerprint: string
          id: string
          min_publish_delay: number
          original_fingerprint: string
          previous_fingerprint: string | null
          proposed_by: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          approved_at?: string | null
          approved_by?: string | null
          batch_id: string
          claim_end: number
          claim_start: number
          created_at?: string
          evidence_hash: string
          fingerprint: string
          id?: string
          min_publish_delay: number
          original_fingerprint: string
          previous_fingerprint?: string | null
          proposed_by?: string | null
          status?: string
        }
        Update: {
          approved_at?: string | null
          approved_by?: string | null
          batch_id?: string
          claim_end?: number
          claim_start?: number
          created_at?: string
          evidence_hash?: string
          fingerprint?: string
          id?: string
          min_publish_delay?: number
          original_fingerprint?: string
          previous_fingerprint?: string | null
          proposed_by?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_schedule_renewals_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "reward_settlement_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      reward_settlement_batches: {
        Row: {
          chain_id: number
          claim_end: number
          claim_start: number
          created_at: string
          distributor: string
          epoch_id: number
          fingerprint: string
          id: string
          leaves: NonNullable<Json>
          program_breakdown: NonNullable<Json>
          publication_verified_at: string | null
          root: string
          source: string
          total_wei: number
        }
        ComputedFields: never
        Insert: {
          chain_id: number
          claim_end: number
          claim_start: number
          created_at?: string
          distributor: string
          epoch_id: number
          fingerprint: string
          id?: string
          leaves: NonNullable<Json>
          program_breakdown?: NonNullable<Json>
          publication_verified_at?: string | null
          root: string
          source?: string
          total_wei: number
        }
        Update: {
          chain_id?: number
          claim_end?: number
          claim_start?: number
          created_at?: string
          distributor?: string
          epoch_id?: number
          fingerprint?: string
          id?: string
          leaves?: NonNullable<Json>
          program_breakdown?: NonNullable<Json>
          publication_verified_at?: string | null
          root?: string
          source?: string
          total_wei?: number
        }
        Relationships: []
      }
      reward_vault_v2_batches: {
        Row: {
          amounts_wei: string[]
          batch_id: string
          contract_address: string
          created_at: string
          publisher: string
          receipt_block: number | null
          receipt_block_hash: string | null
          snapshot_hash: string
          source_ids: string[]
          state: string
          total_wei: number
          tx_hash: string | null
          wallets: string[]
        }
        ComputedFields: never
        Insert: {
          amounts_wei: string[]
          batch_id: string
          contract_address: string
          created_at?: string
          publisher: string
          receipt_block?: number | null
          receipt_block_hash?: string | null
          snapshot_hash: string
          source_ids: string[]
          state?: string
          total_wei: number
          tx_hash?: string | null
          wallets: string[]
        }
        Update: {
          amounts_wei?: string[]
          batch_id?: string
          contract_address?: string
          created_at?: string
          publisher?: string
          receipt_block?: number | null
          receipt_block_hash?: string | null
          snapshot_hash?: string
          source_ids?: string[]
          state?: string
          total_wei?: number
          tx_hash?: string | null
          wallets?: string[]
        }
        Relationships: []
      }
      reward_vault_v2_config: {
        Row: {
          authorized_by: string | null
          batch_cap_wei: number
          chain_id: number
          code_hash: string | null
          contract_address: string | null
          cutover_accepted: boolean
          cutover_at: string | null
          cutover_evidence: Json | null
          daily_cap_wei: number
          deployment_verified: boolean
          enabled: boolean
          financial_enabled: boolean
          id: boolean
          publisher: string | null
          updated_at: string
          verified_queue_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          authorized_by?: string | null
          batch_cap_wei?: number
          chain_id?: number
          code_hash?: string | null
          contract_address?: string | null
          cutover_accepted?: boolean
          cutover_at?: string | null
          cutover_evidence?: Json | null
          daily_cap_wei?: number
          deployment_verified?: boolean
          enabled?: boolean
          financial_enabled?: boolean
          id?: boolean
          publisher?: string | null
          updated_at?: string
          verified_queue_enabled?: boolean
        }
        Update: {
          authorized_by?: string | null
          batch_cap_wei?: number
          chain_id?: number
          code_hash?: string | null
          contract_address?: string | null
          cutover_accepted?: boolean
          cutover_at?: string | null
          cutover_evidence?: Json | null
          daily_cap_wei?: number
          deployment_verified?: boolean
          enabled?: boolean
          financial_enabled?: boolean
          id?: boolean
          publisher?: string | null
          updated_at?: string
          verified_queue_enabled?: boolean
        }
        Relationships: []
      }
      reward_vault_v2_credit_evidence: {
        Row: {
          batch_id: string
          block_hash: string
          block_number: number
          created_at: string
          evidence: NonNullable<Json>
          head_number: number
          tx_hash: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          block_hash: string
          block_number: number
          created_at?: string
          evidence: NonNullable<Json>
          head_number: number
          tx_hash: string
        }
        Update: {
          batch_id?: string
          block_hash?: string
          block_number?: number
          created_at?: string
          evidence?: NonNullable<Json>
          head_number?: number
          tx_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_vault_v2_credit_evidence_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: true
            referencedRelation: "reward_vault_v2_batches"
            referencedColumns: ["batch_id"]
          },
        ]
      }
      reward_vault_v2_hash_candidates: {
        Row: {
          created_at: string
          evidence: Json | null
          id: string
          operation_id: string
          recorded_by: string
          source: string
          status: string
          tx_hash: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          evidence?: Json | null
          id?: string
          operation_id: string
          recorded_by: string
          source: string
          status?: string
          tx_hash: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          evidence?: Json | null
          id?: string
          operation_id?: string
          recorded_by?: string
          source?: string
          status?: string
          tx_hash?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_vault_v2_hash_candidates_operation_id_fkey"
            columns: ["operation_id"]
            isOneToOne: false
            referencedRelation: "reward_vault_v2_signing_attempts"
            referencedColumns: ["operation_id"]
          },
        ]
      }
      reward_vault_v2_identity_approvals: {
        Row: {
          actor_user_id: string
          batch_cap_wei: number
          contract_address: string
          created_at: string
          daily_cap_wei: number
          evidence: NonNullable<Json>
          id: number
          owner: string
          publisher: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          batch_cap_wei: number
          contract_address: string
          created_at?: string
          daily_cap_wei: number
          evidence: NonNullable<Json>
          id?: number
          owner: string
          publisher: string
        }
        Update: {
          actor_user_id?: string
          batch_cap_wei?: number
          contract_address?: string
          created_at?: string
          daily_cap_wei?: number
          evidence?: NonNullable<Json>
          id?: number
          owner?: string
          publisher?: string
        }
        Relationships: []
      }
      reward_vault_v2_signing_attempts: {
        Row: {
          actor_user_id: string
          batch_id: string
          calldata: string
          created_at: string
          evidence: Json | null
          nonce: number
          operation_id: string
          phase: string
          publisher: string
          start_block: number
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          actor_user_id: string
          batch_id: string
          calldata: string
          created_at?: string
          evidence?: Json | null
          nonce: number
          operation_id?: string
          phase?: string
          publisher: string
          start_block: number
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          actor_user_id?: string
          batch_id?: string
          calldata?: string
          created_at?: string
          evidence?: Json | null
          nonce?: number
          operation_id?: string
          phase?: string
          publisher?: string
          start_block?: number
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "reward_vault_v2_signing_attempts_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "reward_vault_v2_batches"
            referencedColumns: ["batch_id"]
          },
        ]
      }
      siwe_nonces: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          nonce: string
          used_at: string | null
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          nonce: string
          used_at?: string | null
          wallet_address: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          nonce?: string
          used_at?: string | null
          wallet_address?: string
        }
        Relationships: []
      }
      social_follows: {
        Row: {
          telegram_confirmed_at: string | null
          telegram_handle: string | null
          updated_at: string
          user_id: string
          x_confirmed_at: string | null
          x_handle: string | null
          youtube_confirmed_at: string | null
          youtube_handle: string | null
        }
        ComputedFields: never
        Insert: {
          telegram_confirmed_at?: string | null
          telegram_handle?: string | null
          updated_at?: string
          user_id: string
          x_confirmed_at?: string | null
          x_handle?: string | null
          youtube_confirmed_at?: string | null
          youtube_handle?: string | null
        }
        Update: {
          telegram_confirmed_at?: string | null
          telegram_handle?: string | null
          updated_at?: string
          user_id?: string
          x_confirmed_at?: string | null
          x_handle?: string | null
          youtube_confirmed_at?: string | null
          youtube_handle?: string | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      swap_tokens: {
        Row: {
          address: string
          chain: string
          created_at: string
          created_by: string | null
          decimals: number
          id: string
          is_active: boolean
          liquidity_verified: boolean
          logo_url: string | null
          name: string
          router_id: number | null
          sort_order: number
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address: string
          chain: string
          created_at?: string
          created_by?: string | null
          decimals?: number
          id?: string
          is_active?: boolean
          liquidity_verified?: boolean
          logo_url?: string | null
          name: string
          router_id?: number | null
          sort_order?: number
          symbol: string
          updated_at?: string
        }
        Update: {
          address?: string
          chain?: string
          created_at?: string
          created_by?: string | null
          decimals?: number
          id?: string
          is_active?: boolean
          liquidity_verified?: boolean
          logo_url?: string | null
          name?: string
          router_id?: number | null
          sort_order?: number
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      trade_operational_events: {
        Row: {
          amount_bucket: string | null
          amount_out_ratio_bps: number | null
          device_category: string
          dex: string
          duration_ms: number | null
          event_name: string
          failure_reason: string | null
          flowbridge_fee_bps: number | null
          gas_estimate: number | null
          gas_used: number | null
          id: string
          network: number
          occurred_at: string
          pool_fees_bps: number | null
          price_impact_bps: number | null
          route_type: string
          session_hash: string | null
          slippage_bps: number | null
          token_in: string | null
          token_out: string | null
          transaction_count: number
        }
        ComputedFields: never
        Insert: {
          amount_bucket?: string | null
          amount_out_ratio_bps?: number | null
          device_category: string
          dex?: string
          duration_ms?: number | null
          event_name: string
          failure_reason?: string | null
          flowbridge_fee_bps?: number | null
          gas_estimate?: number | null
          gas_used?: number | null
          id?: string
          network: number
          occurred_at?: string
          pool_fees_bps?: number | null
          price_impact_bps?: number | null
          route_type: string
          session_hash?: string | null
          slippage_bps?: number | null
          token_in?: string | null
          token_out?: string | null
          transaction_count?: number
        }
        Update: {
          amount_bucket?: string | null
          amount_out_ratio_bps?: number | null
          device_category?: string
          dex?: string
          duration_ms?: number | null
          event_name?: string
          failure_reason?: string | null
          flowbridge_fee_bps?: number | null
          gas_estimate?: number | null
          gas_used?: number | null
          id?: string
          network?: number
          occurred_at?: string
          pool_fees_bps?: number | null
          price_impact_bps?: number | null
          route_type?: string
          session_hash?: string | null
          slippage_bps?: number | null
          token_in?: string | null
          token_out?: string | null
          transaction_count?: number
        }
        Relationships: []
      }
      transactions_history: {
        Row: {
          created_at: string
          direction: string
          from_amount: string
          id: string
          points_earned: number
          status: string
          to_amount: string
          tx_hash: string | null
          tx_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          direction: string
          from_amount: string
          id?: string
          points_earned?: number
          status: string
          to_amount: string
          tx_hash?: string | null
          tx_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          direction?: string
          from_amount?: string
          id?: string
          points_earned?: number
          status?: string
          to_amount?: string
          tx_hash?: string | null
          tx_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "transactions_history_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      verified_activities: {
        Row: {
          action_type: string
          activity_id: string
          amount_raw: string
          campaign_id: string
          created_at: string
          destination_chain_id: number
          evidence_source: string
          intent_hash: string | null
          intent_nonce: string | null
          kind: string
          observed_at: string
          occurred_at: string
          source_chain_id: number
          source_log_index: number
          source_tx_hash: string
          status: string
          token: string
          user_wallet: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          activity_id: string
          amount_raw: string
          campaign_id: string
          created_at?: string
          destination_chain_id: number
          evidence_source?: string
          intent_hash?: string | null
          intent_nonce?: string | null
          kind: string
          observed_at: string
          occurred_at: string
          source_chain_id: number
          source_log_index: number
          source_tx_hash: string
          status?: string
          token: string
          user_wallet: string
        }
        Update: {
          action_type?: string
          activity_id?: string
          amount_raw?: string
          campaign_id?: string
          created_at?: string
          destination_chain_id?: number
          evidence_source?: string
          intent_hash?: string | null
          intent_nonce?: string | null
          kind?: string
          observed_at?: string
          occurred_at?: string
          source_chain_id?: number
          source_log_index?: number
          source_tx_hash?: string
          status?: string
          token?: string
          user_wallet?: string
        }
        Relationships: []
      }
      vote_events: {
        Row: {
          block_number: number
          block_ts: string
          contract: string
          created_at: string
          log_index: number
          project_id: number
          tx_hash: string
          voter: string
        }
        ComputedFields: never
        Insert: {
          block_number: number
          block_ts: string
          contract: string
          created_at?: string
          log_index: number
          project_id: number
          tx_hash: string
          voter: string
        }
        Update: {
          block_number?: number
          block_ts?: string
          contract?: string
          created_at?: string
          log_index?: number
          project_id?: number
          tx_hash?: string
          voter?: string
        }
        Relationships: []
      }
      vote_indexer_state: {
        Row: {
          contract: string
          halt_reason: string | null
          halted: boolean
          id: number
          implementation: string
          last_block: number
          synced_at: string
        }
        ComputedFields: never
        Insert: {
          contract: string
          halt_reason?: string | null
          halted?: boolean
          id?: number
          implementation: string
          last_block: number
          synced_at?: string
        }
        Update: {
          contract?: string
          halt_reason?: string | null
          halted?: boolean
          id?: number
          implementation?: string
          last_block?: number
          synced_at?: string
        }
        Relationships: []
      }
      vote_payout_config: {
        Row: {
          daily_cap_flow: number
          enabled: boolean
          id: number
          min_claim_flow: number
          per_claim_cap_flow: number
          updated_at: string
          updated_by_email: string | null
        }
        ComputedFields: never
        Insert: {
          daily_cap_flow?: number
          enabled?: boolean
          id?: number
          min_claim_flow?: number
          per_claim_cap_flow?: number
          updated_at?: string
          updated_by_email?: string | null
        }
        Update: {
          daily_cap_flow?: number
          enabled?: boolean
          id?: number
          min_claim_flow?: number
          per_claim_cap_flow?: number
          updated_at?: string
          updated_by_email?: string | null
        }
        Relationships: []
      }
      vote_reward_periods: {
        Row: {
          bot_received: number
          created_at: string
          created_by_email: string
          ends_at: string
          flow_per_bot: number
          id: string
          implementation: string
          label: string
          price_evidence: NonNullable<Json>
          starts_at: string
          total_flow: number
          voter_count: number
        }
        ComputedFields: never
        Insert: {
          bot_received: number
          created_at?: string
          created_by_email: string
          ends_at: string
          flow_per_bot: number
          id?: string
          implementation: string
          label: string
          price_evidence: NonNullable<Json>
          starts_at: string
          total_flow: number
          voter_count: number
        }
        Update: {
          bot_received?: number
          created_at?: string
          created_by_email?: string
          ends_at?: string
          flow_per_bot?: number
          id?: string
          implementation?: string
          label?: string
          price_evidence?: NonNullable<Json>
          starts_at?: string
          total_flow?: number
          voter_count?: number
        }
        Relationships: []
      }
      voter_claims: {
        Row: {
          created_at: string
          detail: string | null
          flow: number
          id: string
          status: string
          tx_hash: string | null
          updated_at: string
          wallet: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          flow: number
          id?: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
          wallet: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          flow?: number
          id?: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
          wallet?: string
        }
        Relationships: []
      }
      voter_credits: {
        Row: {
          flow: number
          period_id: string
          tier: string
          votes: number
          wallet: string
        }
        ComputedFields: never
        Insert: {
          flow: number
          period_id: string
          tier: string
          votes: number
          wallet: string
        }
        Update: {
          flow?: number
          period_id?: string
          tier?: string
          votes?: number
          wallet?: string
        }
        Relationships: [
          {
            foreignKeyName: "voter_credits_period_id_fkey"
            columns: ["period_id"]
            isOneToOne: false
            referencedRelation: "vote_reward_periods"
            referencedColumns: ["id"]
          },
        ]
      }
      wallet_auth_request_windows: {
        Row: {
          requests: number
          scope: string
          window_start: string
        }
        ComputedFields: never
        Insert: {
          requests?: number
          scope: string
          window_start: string
        }
        Update: {
          requests?: number
          scope?: string
          window_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      autotrade_managed_pending: {
        Row: {
          account: string | null
          approved: boolean | null
          cap_usdt6: number | null
          created_at: string | null
          effect_key: string | null
          execution_index: number | null
          expires_at: string | null
          fingerprint: string | null
          gas_approved: boolean | null
          infrastructure_reviewed: boolean | null
          order_authorized: boolean | null
          order_id: string | null
          order_version: number | null
          request_json: Json | null
          security_reviewed: boolean | null
          total_gas_cap_wei: number | null
          valuation_at: string | null
          valuation_usdt6_per_bot: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "autotrade_managed_intents_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "autotrade_orders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      acquire_reviewed_reward_publication: {
        Args: {
          p_actor: string
          p_batch: string
          p_calldata: string
          p_fingerprint: string
          p_nonce: number
          p_sender: string
          p_start: number
        }
        Returns: string
      }
      acquire_reward_publication: {
        Args: {
          p_actor: string
          p_batch: string
          p_calldata: string
          p_nonce: number
          p_sender: string
          p_start: number
        }
        Returns: string
      }
      acquire_vault_v2_signing: {
        Args: {
          p_actor: string
          p_batch: string
          p_calldata: string
          p_daily: number
          p_free: number
          p_nonce: number
          p_observed: string
          p_source_hash: string
          p_start: number
          p_wallet: string
        }
        Returns: string
      }
      admin_bind_core_swap_evidence: {
        Args: {
          p_activity_id: string
          p_chain_id: number
          p_source_log_index: number
          p_tx_hash: string
        }
        Returns: {
          out_activity_key: string
          out_base_points: number
          out_bound: boolean
          out_ledger_id: string
          out_points: number
        }[]
      }
      admin_bind_wallet: {
        Args: { p_user_id: string; p_wallet: string }
        Returns: {
          binding_changes_count: number
          claimed_tokens: number
          created_at: string
          email: string
          flow_points: number
          id: string
          last_binding_change: string | null
          points_referral_activity: number
          points_referral_signup: number
          points_self: number
          referral_code: string | null
          referred_by: string | null
          total_swap_volume_usd: number
          wallet_address: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_record_router_v3_swap_evidence: {
        Args: {
          p_action_type: string
          p_activity_id: string
          p_amount_raw: number
          p_occurred_at: string
          p_source_chain_id: number
          p_source_log_index: number
          p_source_tx_hash: string
          p_token: string
          p_user_wallet: string
        }
        Returns: {
          activity_id: string
          inserted: boolean
        }[]
      }
      admin_record_verified_activity: {
        Args: {
          p_action_type: string
          p_activity_id: string
          p_amount_raw: string
          p_campaign_id: string
          p_destination_chain_id: number
          p_intent_hash: string
          p_intent_nonce: string
          p_kind: string
          p_observed_at: string
          p_occurred_at: string
          p_source_chain_id: number
          p_source_log_index: number
          p_source_tx_hash: string
          p_token: string
          p_user_wallet: string
        }
        Returns: {
          activity_id: string
          inserted: boolean
        }[]
      }
      admin_settle_campaign_completion: {
        Args: {
          p_activity_ids: string[]
          p_campaign_id: string
          p_completed_at?: string
          p_completion_id: string
          p_task_id: string
          p_user_wallet: string
        }
        Returns: {
          completion_id: string
          inserted: boolean
          points_awarded: number
        }[]
      }
      adventure_assert_preview: { Args: { p_user: string }; Returns: undefined }
      adventure_preview_setting: {
        Args: {
          p_actor: string
          p_cooldown: number
          p_enabled: boolean
          p_reason: string
          p_wallet: string
        }
        Returns: undefined
      }
      adventure_quiz: {
        Args: {
          p_answers?: Json
          p_challenge?: string
          p_topic: string
          p_user: string
        }
        Returns: Json
      }
      adventure_sync: { Args: { p_user: string }; Returns: Json }
      approve_reward_schedule: {
        Args: {
          p_actor: string
          p_delay: number
          p_email: string
          p_evidence: string
          p_id: string
          p_now: number
          p_wallet: string
        }
        Returns: boolean
      }
      authorize_vault_v2_cutover: {
        Args: {
          p_actor: string
          p_batch_cap: number
          p_code: string
          p_contract: string
          p_cutover: string
          p_daily_cap: number
          p_evidence: Json
          p_publisher: string
          p_state_hash: string
          p_wallet: string
        }
        Returns: boolean
      }
      auto_approve_funded_payout: {
        Args: {
          p_available: number
          p_backing: number
          p_evidence: Json
          p_funded: number
          p_hash: string
          p_observed: string
          p_points: number
          p_programs: Json
          p_settled: number
          p_state_hash: string
          p_user: string
          p_wallet: string
        }
        Returns: Json
      }
      auto_approve_payout: {
        Args: {
          p_available: number
          p_evidence: Json
          p_funded: number
          p_hash: string
          p_points: number
          p_settled: number
          p_user: string
          p_wallet: string
        }
        Returns: Json
      }
      auto_approve_payout_v2: {
        Args: {
          p_available: number
          p_evidence: Json
          p_funded: number
          p_hash: string
          p_points: number
          p_programs: Json
          p_settled: number
          p_user: string
          p_wallet: string
        }
        Returns: Json
      }
      autotrade_acquire_lease: {
        Args: { _holder: string; _name: string; _ttl_seconds: number }
        Returns: number
      }
      autotrade_create_paper_sell: {
        Args: {
          _actor: string
          _demo_seed: number
          _id: string
          _order: Json
          _request: Json
        }
        Returns: string
      }
      autotrade_heartbeat: {
        Args: {
          _block: number
          _fencing: number
          _holder: string
          _name: string
          _ttl_seconds: number
        }
        Returns: boolean
      }
      autotrade_managed_effect: {
        Args: {
          _attempt: string
          _fencing: number
          _fingerprint: string
          _holder: string
          _key: string
          _op: string
          _order_id: string
          _patch: Json
          _request: Json
        }
        Returns: Json
      }
      autotrade_paper_advance_effect: {
        Args: {
          _decision: Json
          _event: Json
          _expected_version: number
          _fencing: number
          _holder: string
          _key: string
          _next_order: Json
          _order_id: string
          _patch: Json
          _require_unpaused: boolean
        }
        Returns: undefined
      }
      autotrade_paper_reserve_effect: {
        Args: {
          _account: string
          _call_json: Json
          _chain_id: number
          _expected_version: number
          _fencing: number
          _holder: string
          _key: string
          _order_id: string
          _parent_key: string
          _side: string
        }
        Returns: {
          account: string
          call_json: Json | null
          chain_id: number
          created_at: string
          fencing: number | null
          idempotency_key: string
          mined_block: number | null
          mined_hash: string | null
          nonce: number
          order_id: string
          parent_key: string
          side: string
          signed_raw: string | null
          state: string
          tx_hash: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "autotrade_outbox"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      autotrade_paper_transition: {
        Args: {
          _actor: string
          _decision: Json
          _event: Json
          _expected_version: number
          _fencing?: number
          _holder?: string
          _next_order: Json
          _order_id: string
        }
        Returns: undefined
      }
      autotrade_release_lease: {
        Args: { _fencing: number; _holder: string; _name: string }
        Returns: undefined
      }
      award_referral_milestone_v366: {
        Args: {
          p_day: string
          p_milestone: string
          p_month: string
          p_referee: string
          p_referrer: string
        }
        Returns: Json
      }
      award_signup_bonus: {
        Args: {
          p_bonus?: number
          p_pay_referrer: boolean
          p_policy_version: string
          p_referrer_id: string
          p_user_id: string
          p_wallet: string
        }
        Returns: Json
      }
      bind_referral_v367: {
        Args: { p_code: string; p_user: string }
        Returns: Json
      }
      bind_verified_identity: {
        Args: { p_nonce?: string; p_user_id: string; p_wallet: string }
        Returns: {
          binding_changes_count: number
          claimed_tokens: number
          created_at: string
          email: string
          flow_points: number
          id: string
          last_binding_change: string | null
          points_referral_activity: number
          points_referral_signup: number
          points_self: number
          referral_code: string | null
          referred_by: string | null
          total_swap_volume_usd: number
          wallet_address: string | null
        }
        SetofOptions: {
          from: "*"
          to: "profiles"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      carryover_admin: {
        Args: { p_actor: string; p_wallet: string }
        Returns: string
      }
      confirm_legacy_carryover:
        | {
            Args: {
              p_actor: string
              p_free_wei: number
              p_goodwill_budget: number
              p_hash: string
              p_snapshot: string
              p_verified: number
              p_wallet: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_actor: string
              p_evidence: Json
              p_free_wei: number
              p_goodwill_budget: number
              p_hash: string
              p_observed: string
              p_snapshot: string
              p_verified: number
              p_wallet: string
            }
            Returns: Json
          }
      confirm_program_backing: {
        Args: {
          p_actor: string
          p_chain: Json
          p_email: string
          p_expected_hash: string
          p_id: string
        }
        Returns: Json
      }
      confirm_reward_funding_snapshot: {
        Args: {
          p_actor: string
          p_email: string
          p_expected_hash: string
          p_role: string
          p_snapshot: string
        }
        Returns: Json
      }
      confirm_reward_publication: {
        Args: {
          p_actor: string
          p_attempt: string
          p_block: number
          p_block_hash: string
          p_email: string
          p_hash: string
          p_role: string
        }
        Returns: boolean
      }
      confirm_vault_v2_credit: {
        Args: {
          p_batch: string
          p_block: number
          p_block_hash: string
          p_evidence: Json
          p_hash: string
          p_head: number
          p_snapshot: string
        }
        Returns: boolean
      }
      confirm_vault_v2_funding_snapshot: {
        Args: {
          p_actor: string
          p_chain: Json
          p_email: string
          p_expected_hash: string
          p_role: string
          p_snapshot: string
        }
        Returns: Json
      }
      consume_wallet_auth_request: {
        Args: { p_wallet_digest: string }
        Returns: boolean
      }
      create_reward_funding_snapshot: {
        Args: {
          p_actor: string
          p_email: string
          p_evidence: Json
          p_ids: string[]
          p_note: string
          p_program: string
        }
        Returns: string
      }
      credit_vote_period: {
        Args: { p_credits: Json; p_period: Json }
        Returns: string
      }
      decide_program_backing: {
        Args: {
          p_actor: string
          p_decision: string
          p_email: string
          p_expected_hash: string
          p_id: string
        }
        Returns: Json
      }
      decide_reward_evidence_exception: {
        Args: {
          p_actor: string
          p_decision: string
          p_email: string
          p_note: string
          p_review: string
        }
        Returns: string
      }
      decide_reward_evidence_group: {
        Args: {
          p_actor: string
          p_decision: string
          p_email: string
          p_group: string
          p_note: string
        }
        Returns: string
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      increase_reward_budget: {
        Args: {
          p_actor_email: string
          p_delta: number
          p_program: string
          p_reason: string
        }
        Returns: {
          funding_verified: boolean
          program_id: string
          reserved_points: number
          status: string
          total_points: number
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "reward_budgets"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      legacy_carryover_preview: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      legacy_carryover_state_hash: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      link_payout_approval: {
        Args: { p_approval: string; p_batch: string; p_tx: string }
        Returns: Json
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      persist_funded_reward_batch: {
        Args: {
          p_end: number
          p_epoch: number
          p_evidence: string
          p_fingerprint: string
          p_leaves: Json
          p_programs: Json
          p_root: string
          p_start: number
          p_total: number
        }
        Returns: string
      }
      propose_program_backing: {
        Args: {
          p_actor: string
          p_chain: Json
          p_email: string
          p_ids: string[]
          p_note: string
          p_program: string
        }
        Returns: Json
      }
      propose_reward_evidence_exception: {
        Args: {
          p_actor: string
          p_email: string
          p_ledger: string
          p_price_evidence: Json
          p_rationale: string
          p_uncertainty: string
        }
        Returns: string
      }
      propose_reward_evidence_group: {
        Args: {
          p_actor: string
          p_email: string
          p_ids: string[]
          p_rationale: string
          p_uncertainty: string
        }
        Returns: string
      }
      purge_siwe_nonces: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      reconcile_reward_publication: {
        Args: {
          p_attempt: string
          p_block: number
          p_block_hash: string
          p_hash: string
          p_operation: string
        }
        Returns: boolean
      }
      record_vault_v2_hash_candidate: {
        Args: {
          p_actor: string
          p_hash: string
          p_operation: string
          p_source: string
          p_wallet: string
        }
        Returns: string
      }
      refresh_funded_batch_schedule: {
        Args: {
          p_batch: string
          p_delay: number
          p_end: number
          p_evidence: string
          p_fingerprint: string
          p_now: number
          p_start: number
        }
        Returns: boolean
      }
      reject_vault_v2_hash_candidate: {
        Args: {
          p_actor: string
          p_evidence: Json
          p_hash: string
          p_operation: string
          p_wallet: string
        }
        Returns: boolean
      }
      reserve_reward_budget: {
        Args: {
          p_actor_email: string
          p_ledger_ids: string[]
          p_program: string
          p_reason: string
        }
        Returns: Json
      }
      reserve_vault_v2_awards: {
        Args: {
          p_amounts: string[]
          p_batch_id: string
          p_contract: string
          p_ids: string[]
          p_publisher: string
          p_snapshot_hash: string
          p_total: number
          p_wallets: string[]
        }
        Returns: undefined
      }
      reserve_vault_v2_new_awards: {
        Args: {
          p_amounts: string[]
          p_batch: string
          p_block: number
          p_block_hash: string
          p_evidence: string
          p_free: number
          p_hash: string
          p_ids: string[]
          p_observed: string
          p_reconciliation: Json
          p_total: number
          p_wallets: string[]
        }
        Returns: string
      }
      reserve_voter_claim: { Args: { p_wallet: string }; Returns: Json }
      retire_unapproved_reward_draft: {
        Args: {
          p_batch: string
          p_delay: number
          p_epoch: number
          p_now: number
        }
        Returns: boolean
      }
      reward_exception_evidence: { Args: { p_ledger: string }; Returns: Json }
      reward_funding_hash: { Args: { p_ids: string[] }; Returns: string }
      reward_payout_evidence_hash: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      reward_uint256_hex: { Args: { n: number }; Returns: string }
      set_funded_reward_automation: {
        Args: {
          p_actor: string
          p_enabled: boolean
          p_suspended: boolean
          p_wallet: string
        }
        Returns: boolean
      }
      set_identity_recovery: {
        Args: {
          p_actor: string
          p_evidence: string
          p_expiry: string
          p_reason: string
          p_revoke: boolean
          p_target: string
          p_user: string
          p_wallet: string
        }
        Returns: undefined
      }
      stage_legacy_carryover:
        | {
            Args: { p_actor: string; p_hash: string; p_wallet: string }
            Returns: string
          }
        | {
            Args: { p_hash: string; p_items: Json; p_summary: Json }
            Returns: string
          }
      sync_vault_v2_settings: {
        Args: {
          p_actor: string
          p_batch_cap: number
          p_contract: string
          p_daily_cap: number
          p_evidence: Json
          p_owner: string
          p_publisher: string
          p_wallet: string
        }
        Returns: boolean
      }
      top_flowbridge_voters: {
        Args: { p_limit: number; p_since: string; p_until: string }
        Returns: {
          voter: string
          votes: number
        }[]
      }
      transition_reward_publication: {
        Args: {
          p_actor: string
          p_attempt: string
          p_hash?: string
          p_operation: string
          p_phase: string
          p_retry_safe?: boolean
        }
        Returns: boolean
      }
      transition_vault_v2_signing: {
        Args: {
          p_actor: string
          p_evidence: Json
          p_hash: string
          p_operation: string
          p_phase: string
          p_wallet: string
        }
        Returns: boolean
      }
      vault_v2_backing_chain_check: {
        Args: { p_chain: Json; p_required_points: number }
        Returns: undefined
      }
      vault_v2_backing_eligible_ids: {
        Args: { p_ids: string[]; p_program: string }
        Returns: string[]
      }
      vault_v2_backing_hash: {
        Args: {
          p_code_hash: string
          p_contract: string
          p_ids: string[]
          p_points: number
          p_program: string
        }
        Returns: string
      }
      vault_v2_canonical_sources: {
        Args: { p_allocated: boolean; p_ids: string[] }
        Returns: {
          created_at: string
          destination: string
          economic_award_id: string
          id: string
          points: number
          policy_version: string
          program_id: string
          user_id: string
          wallet: string
        }[]
      }
      vault_v2_pinned_unfunded_points: {
        Args: { p_exclude?: string }
        Returns: number
      }
      vault_v2_source_hash: { Args: { p_ids: string[] }; Returns: string }
      vault_v2_source_rows: {
        Args: Record<PropertyKey, never>
        Returns: {
          created_at: string
          destination: string
          economic_award_id: string
          id: string
          points: number
          policy_version: string
          program_id: string
          wallet: string
        }[]
      }
      vault_v2_source_rows_scan: {
        Args: { p_after: string; p_ids: string[]; p_limit: number }
        Returns: {
          created_at: string
          destination: string
          economic_award_id: string
          id: string
          points: number
          policy_version: string
          program_id: string
          user_id: string
          wallet: string
        }[]
      }
      vault_v2_source_summary: {
        Args: Record<PropertyKey, never>
        Returns: {
          source_count: number
          source_points: number
        }[]
      }
      vault_v2_uncredited_points: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      vote_proposal_once: {
        Args: { p_id: string; p_user: string }
        Returns: Json
      }
      voter_available_flow: { Args: { p_wallet: string }; Returns: number }
      write_audited_site_setting: {
        Args: {
          p_actor: string
          p_email: string
          p_key: string
          p_value: Json
          p_wallet: string
        }
        Returns: undefined
      }
    }
    Enums: {
      campaign_review_state:
        | "draft"
        | "submitted"
        | "changes_requested"
        | "approved"
        | "published"
        | "paused"
        | "ended"
      campaign_reward_type: "campaign_pts" | "flow_points_bonus" | "flow_token"
      partner_member_role: "partner_admin" | "partner_editor" | "partner_viewer"
      partner_org_status: "pending" | "verified" | "rejected" | "suspended"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      campaign_review_state: [
        "draft",
        "submitted",
        "changes_requested",
        "approved",
        "published",
        "paused",
        "ended",
      ],
      campaign_reward_type: ["campaign_pts", "flow_points_bonus", "flow_token"],
      partner_member_role: [
        "partner_admin",
        "partner_editor",
        "partner_viewer",
      ],
      partner_org_status: ["pending", "verified", "rejected", "suspended"],
    },
  },
} as const
