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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      csv_credit_ledger: {
        Row: {
          created_at: string
          delta: number
          entry_type: string
          id: string
          order_id: string | null
          source_key: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delta: number
          entry_type: string
          id?: string
          order_id?: string | null
          source_key: string
          user_id: string
        }
        Update: {
          created_at?: string
          delta?: number
          entry_type?: string
          id?: string
          order_id?: string | null
          source_key?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csv_credit_ledger_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "csv_payment_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      csv_credit_wallets: {
        Row: {
          balance: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          balance?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      csv_editorial_projects: {
        Row: {
          attempt_id: string | null
          completed_scenes: number
          debit_id: string
          direction_attempts: number
          id: string
          lease_until: string | null
          order_id: string
          scene_count: number
          script_hash: string
          user_id: string
          voice_attempts: number
        }
        ComputedFields: never
        Insert: {
          attempt_id?: string | null
          completed_scenes?: number
          debit_id: string
          direction_attempts?: number
          id: string
          lease_until?: string | null
          order_id: string
          scene_count: number
          script_hash: string
          user_id: string
          voice_attempts?: number
        }
        Update: {
          attempt_id?: string | null
          completed_scenes?: number
          debit_id?: string
          direction_attempts?: number
          id?: string
          lease_until?: string | null
          order_id?: string
          scene_count?: number
          script_hash?: string
          user_id?: string
          voice_attempts?: number
        }
        Relationships: [
          {
            foreignKeyName: "csv_editorial_projects_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "csv_payment_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      csv_payment_events: {
        Row: {
          created_at: string
          event_id: string
          event_type: string
          order_id: string
          provider_payment_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_id: string
          event_type: string
          order_id: string
          provider_payment_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          event_type?: string
          order_id?: string
          provider_payment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "csv_payment_events_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "csv_payment_orders"
            referencedColumns: ["id"]
          },
        ]
      }
      csv_payment_orders: {
        Row: {
          amount_cents: number
          created_at: string
          credit_count: number
          environment: string
          expires_at: string | null
          id: string
          paid_at: string | null
          provider_payment_id: string | null
          provider_qr_id: string | null
          qr_payload: string | null
          request_id: string
          sku: string
          state: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents: number
          created_at?: string
          credit_count: number
          environment?: string
          expires_at?: string | null
          id?: string
          paid_at?: string | null
          provider_payment_id?: string | null
          provider_qr_id?: string | null
          qr_payload?: string | null
          request_id: string
          sku: string
          state?: string
          user_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          credit_count?: number
          environment?: string
          expires_at?: string | null
          id?: string
          paid_at?: string | null
          provider_payment_id?: string | null
          provider_qr_id?: string | null
          qr_payload?: string | null
          request_id?: string
          sku?: string
          state?: string
          user_id?: string
        }
        Relationships: []
      }
      explainer_generations: {
        Row: {
          created_at: string
          engine: string
          id: string
          keywords: string[]
          plan: NonNullable<Json>
          rated_at: string | null
          rating: string | null
          reason: string | null
          script: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          engine?: string
          id?: string
          keywords?: string[]
          plan: NonNullable<Json>
          rated_at?: string | null
          rating?: string | null
          reason?: string | null
          script: string
        }
        Update: {
          created_at?: string
          engine?: string
          id?: string
          keywords?: string[]
          plan?: NonNullable<Json>
          rated_at?: string | null
          rating?: string | null
          reason?: string | null
          script?: string
        }
        Relationships: []
      }
      studio_ai_state: {
        Row: {
          id: string
          kind: string
          message: string
          status_code: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          kind: string
          message: string
          status_code: number
          updated_at?: string
        }
        Update: {
          id?: string
          kind?: string
          message?: string
          status_code?: number
          updated_at?: string
        }
        Relationships: []
      }
      studio_productions: {
        Row: {
          aspect_ratio: string
          created_at: string
          duration: number
          error_message: string | null
          gateway_id: string | null
          id: string
          progress: number
          prompt: string
          resolution: string
          status: string
          storage_path: string | null
          style: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          aspect_ratio?: string
          created_at?: string
          duration?: number
          error_message?: string | null
          gateway_id?: string | null
          id?: string
          progress?: number
          prompt: string
          resolution?: string
          status?: string
          storage_path?: string | null
          style: string
          user_id: string
        }
        Update: {
          aspect_ratio?: string
          created_at?: string
          duration?: number
          error_message?: string | null
          gateway_id?: string | null
          id?: string
          progress?: number
          prompt?: string
          resolution?: string
          status?: string
          storage_path?: string | null
          style?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      csv_apply_verified_payment: {
        Args: {
          p_event_id: string
          p_order_id: string
          p_provider_payment_id: string
        }
        Returns: string
      }
      csv_begin_editorial_attempt: {
        Args: {
          p_environment: string
          p_hash: string
          p_kind: string
          p_project: string
          p_scene: number
          p_scenes: number
          p_user: string
        }
        Returns: Json
      }
      csv_claim_pix_recheck: { Args: { p_order: string }; Returns: boolean }
      csv_editorial_access: {
        Args: { p_environment: string; p_user: string }
        Returns: Json
      }
      csv_finish_editorial_attempt: {
        Args: {
          p_attempt: string
          p_kind: string
          p_project: string
          p_scene: number
          p_success: boolean
          p_user: string
        }
        Returns: boolean
      }
      csv_open_pix_order: {
        Args: {
          p_amount: number
          p_count: number
          p_environment: string
          p_request: string
          p_sku: string
          p_user: string
        }
        Returns: Json
      }
      csv_return_unused_editorial_credit: {
        Args: { p_project: string; p_user: string }
        Returns: undefined
      }
      csv_revoke_payment: {
        Args: { p_order: string; p_payment: string; p_state: string }
        Returns: undefined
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
    Enums: {},
  },
} as const
