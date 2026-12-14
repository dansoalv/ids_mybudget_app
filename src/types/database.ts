export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          display_name: string;
          avatar_url: string | null;
          default_currency: string;
          locale: string;
          timezone: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          display_name: string;
          avatar_url?: string | null;
          default_currency?: string;
          locale?: string;
          timezone?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["profiles"]["Insert"]>;
        Relationships: [];
      };
      transfer_accounts: {
        Row: {
          user_id: string;
          account_holder_name: string;
          bank_name: string;
          clabe: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          account_holder_name: string;
          bank_name: string;
          clabe: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["transfer_accounts"]["Insert"]>;
        Relationships: [];
      };
      subscriptions: {
        Row: {
          user_id: string;
          plan: Database["public"]["Enums"]["subscription_plan"];
          status: Database["public"]["Enums"]["subscription_status"];
          stripe_customer_id: string | null;
          stripe_subscription_id: string | null;
          stripe_price_id: string | null;
          billing_interval: Database["public"]["Enums"]["billing_interval"] | null;
          current_period_starts_at: string | null;
          current_period_ends_at: string | null;
          trial_ends_at: string | null;
          trial_used_at: string | null;
          grace_period_ends_at: string | null;
          cancel_at_period_end: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          user_id: string;
          plan?: Database["public"]["Enums"]["subscription_plan"];
          status?: Database["public"]["Enums"]["subscription_status"];
          stripe_customer_id?: string | null;
          stripe_subscription_id?: string | null;
          stripe_price_id?: string | null;
          billing_interval?: Database["public"]["Enums"]["billing_interval"] | null;
          current_period_starts_at?: string | null;
          current_period_ends_at?: string | null;
          trial_ends_at?: string | null;
          trial_used_at?: string | null;
          grace_period_ends_at?: string | null;
          cancel_at_period_end?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["subscriptions"]["Insert"]>;
        Relationships: [];
      };
      stripe_events: {
        Row: {
          event_id: string;
          event_type: string;
          livemode: boolean;
          api_version: string | null;
          event_created_at: string;
          processed_at: string;
        };
        Insert: {
          event_id: string;
          event_type: string;
          livemode: boolean;
          api_version?: string | null;
          event_created_at: string;
          processed_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["stripe_events"]["Insert"]>;
        Relationships: [];
      };
      groups: {
        Row: {
          id: string;
          owner_id: string;
          name: string;
          kind: Database["public"]["Enums"]["group_kind"];
          currency: string;
          archived_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id: string;
          name: string;
          kind?: Database["public"]["Enums"]["group_kind"];
          currency?: string;
          archived_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["groups"]["Insert"]>;
        Relationships: [];
      };
      group_members: {
        Row: {
          group_id: string;
          user_id: string;
          role: Database["public"]["Enums"]["group_role"];
          joined_at: string;
        };
        Insert: {
          group_id: string;
          user_id: string;
          role?: Database["public"]["Enums"]["group_role"];
          joined_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_members"]["Insert"]>;
        Relationships: [];
      };
      group_invitations: {
        Row: {
          id: string;
          group_id: string;
          email: string | null;
          token_hash: string;
          role: Database["public"]["Enums"]["group_role"];
          status: Database["public"]["Enums"]["invitation_status"];
          invited_by: string;
          accepted_by: string | null;
          expires_at: string;
          accepted_at: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          email?: string | null;
          token_hash: string;
          role?: Database["public"]["Enums"]["group_role"];
          status?: Database["public"]["Enums"]["invitation_status"];
          invited_by: string;
          accepted_by?: string | null;
          expires_at?: string;
          accepted_at?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["group_invitations"]["Insert"]>;
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          owner_id: string | null;
          group_id: string | null;
          created_by: string;
          paid_by: string | null;
          kind: Database["public"]["Enums"]["transaction_kind"];
          title: string;
          category: string;
          amount_cents: number;
          currency: string;
          notes: string | null;
          occurred_at: string;
          recurring_transaction_id: string | null;
          recurrence_date: string | null;
          budget_item_id: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          owner_id?: string | null;
          group_id?: string | null;
          created_by: string;
          paid_by?: string | null;
          kind: Database["public"]["Enums"]["transaction_kind"];
          title: string;
          category: string;
          amount_cents: number;
          currency?: string;
          notes?: string | null;
          occurred_at?: string;
          recurring_transaction_id?: string | null;
          recurrence_date?: string | null;
          budget_item_id?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["transactions"]["Insert"]>;
        Relationships: [];
      };
      budget_months: {
        Row: {
          user_id: string;
          month: string;
          income_cents: number;
          frequency: "monthly" | "semimonthly" | "weekly";
          weekday: number | null;
        };
        Insert: Omit<Database["public"]["Tables"]["budget_months"]["Row"], "weekday"> & { weekday?: number | null };
        Update: Partial<Database["public"]["Tables"]["budget_months"]["Insert"]>;
        Relationships: [];
      };
      budget_items: {
        Row: { id: string; user_id: string; name: string; category: string; archived_at: string | null };
        Insert: { id?: string; user_id: string; name: string; category: string; archived_at?: string | null };
        Update: Partial<Database["public"]["Tables"]["budget_items"]["Insert"]>;
        Relationships: [];
      };
      budget_month_lines: {
        Row: {
          user_id: string; month: string; budget_item_id: string; name: string; category: string;
          kind: "fixed" | "variable"; amount_cents: number; due_day: number | null;
          tag_id: string | null; category_label: string | null;
        };
        Insert: Omit<Database["public"]["Tables"]["budget_month_lines"]["Row"], "due_day" | "tag_id" | "category_label">
          & { due_day?: number | null; tag_id?: string | null; category_label?: string | null };
        Update: Partial<Database["public"]["Tables"]["budget_month_lines"]["Insert"]>;
        Relationships: [];
      };
      budget_cards: {
        Row: { user_id: string; id: string; name: string };
        Insert: { user_id: string; id?: string; name: string };
        Update: { name?: string };
        Relationships: [];
      };
      budget_tags: {
        Row: { user_id: string; id: string; name: string; card_id: string | null };
        Insert: { user_id: string; id?: string; name: string; card_id?: string | null };
        Update: { name?: string; card_id?: string | null };
        Relationships: [];
      };
      budget_reserve_checks: {
        Row: { user_id: string; month: string; period_key: string; group_key: string; signature: string };
        Insert: Database["public"]["Tables"]["budget_reserve_checks"]["Row"];
        Update: { signature?: string };
        Relationships: [];
      };
      monthly_budgets: {
        Row: {
          id: string;
          user_id: string;
          month: string;
          category: string;
          limit_cents: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          month: string;
          category: string;
          limit_cents: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["monthly_budgets"]["Insert"]>;
        Relationships: [];
      };
      recurring_transactions: {
        Row: {
          id: string;
          user_id: string;
          kind: Database["public"]["Enums"]["transaction_kind"];
          title: string;
          category: string;
          amount_cents: number;
          currency: string;
          frequency: Database["public"]["Enums"]["recurrence_frequency"];
          day_of_month: number | null;
          next_run_on: string;
          reminder_days_before: number;
          active: boolean;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          kind: Database["public"]["Enums"]["transaction_kind"];
          title: string;
          category: string;
          amount_cents: number;
          currency?: string;
          frequency: Database["public"]["Enums"]["recurrence_frequency"];
          day_of_month?: number | null;
          next_run_on: string;
          reminder_days_before?: number;
          active?: boolean;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["recurring_transactions"]["Insert"]>;
        Relationships: [];
      };
      expense_splits: {
        Row: {
          transaction_id: string;
          user_id: string;
          amount_cents: number;
          created_at: string;
        };
        Insert: {
          transaction_id: string;
          user_id: string;
          amount_cents: number;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["expense_splits"]["Insert"]>;
        Relationships: [];
      };
      settlements: {
        Row: {
          id: string;
          group_id: string;
          payer_id: string;
          payee_id: string;
          amount_cents: number;
          currency: string;
          note: string | null;
          settled_at: string;
          created_by: string;
          created_at: string;
        };
        Insert: {
          id?: string;
          group_id: string;
          payer_id: string;
          payee_id: string;
          amount_cents: number;
          currency?: string;
          note?: string | null;
          settled_at?: string;
          created_by: string;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["settlements"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: {
      group_member_balances: {
        Row: {
          group_id: string | null;
          user_id: string | null;
          currency: string | null;
          balance_cents: number | null;
        };
        Relationships: [];
      };
      group_spending_totals: {
        Row: {
          group_id: string | null;
          currency: string | null;
          expense_count: number | null;
          total_expense_cents: number | null;
        };
        Relationships: [];
      };
    };
    Functions: {
      save_budget_envelope_line: {
        Args: Database["public"]["Functions"]["save_personal_budget_line"]["Args"] & {
          p_tag_id: string | null; p_category_label: string | null;
        };
        Returns: string;
      };
      copy_budget_month_with_tags: Database["public"]["Functions"]["copy_personal_budget_month"];
      save_personal_budget_line: {
        Args: {
          p_month: string; p_item_id: string | null; p_name: string | null; p_category: string | null;
          p_kind: string; p_amount_cents: number; p_due_day: number | null;
        };
        Returns: string;
      };
      get_personal_plan_actuals: {
        Args: { p_end_month: string; p_month_count: number };
        Returns: Json;
      };
      get_personal_plan_history: {
        Args: { p_first_month: string; p_last_month: string };
        Returns: { month: string; planned_cents: number }[];
      };
      copy_personal_budget_month: {
        Args: { p_source_month: string; p_target_month: string };
        Returns: string[];
      };
      accept_group_invitation: {
        Args: { p_token: string };
        Returns: string;
      };
      create_shared_expense: {
        Args: {
          p_group_id: string;
          p_title: string;
          p_category: string;
          p_amount_cents: number;
          p_paid_by: string;
          p_splits: Json;
          p_occurred_at?: string;
          p_notes?: string | null;
          p_client_id?: string;
        };
        Returns: string;
      };
      update_shared_expense: {
        Args: {
          p_transaction_id: string;
          p_group_id: string;
          p_title: string;
          p_category: string;
          p_amount_cents: number;
          p_paid_by: string;
          p_splits: Json;
          p_occurred_at: string;
        };
        Returns: string;
      };
      materialize_due_recurring_transactions: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
    };
    Enums: {
      group_kind: "household" | "trip" | "friends" | "other";
      group_role: "owner" | "admin" | "member";
      invitation_status: "pending" | "accepted" | "revoked" | "expired";
      transaction_kind: "income" | "expense";
      subscription_plan: "free" | "plus" | "family";
      subscription_status: "active" | "trialing" | "past_due" | "incomplete" | "unpaid" | "paused" | "canceled";
      billing_interval: "month" | "year";
      recurrence_frequency: "weekly" | "monthly";
    };
    CompositeTypes: Record<never, never>;
  };
};
