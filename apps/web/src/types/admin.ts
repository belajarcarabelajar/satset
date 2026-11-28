export interface AdminSubscription {
  id: string;
  user_id: string;
  user_email?: string;
  user_created_at?: string | null;
  status: string;
  plan_tier?: string;
  creem_subscription_id: string | null;
  creem_product_id: string | null;
  creem_customer_id?: string | null;
  current_period_start: string | null;
  current_period_end: string | null;
  created_at: string;
  mode?: string;
  is_banned?: boolean;
  metadata?: Record<string, unknown>;
}

export interface CreemCustomer {
  id: string;
  email?: string;
  name?: string;
  country?: string;
  created_at?: string;
}

export interface CreemTransaction {
  id: string;
  status?: string;
  amount?: number;
  currency?: string;
  customer?: { email?: string };
  customer_id?: string;
  created_at?: string;
}

export interface CreemProduct {
  id: string;
  name?: string;
  price?: number;
  billing_type?: string;
  billing_period?: string;
  active?: boolean;
}

export interface LocalDiscount {
  id: string;
  creem_id: string | null;
  name: string;
  code: string;
  type: "percentage" | "fixed";
  amount: number | null;
  currency: string | null;
  percentage: number | null;
  duration: "forever" | "once" | "repeating";
  duration_in_months: number | null;
  expiry_date: string | null;
  max_redemptions: number | null;
  redeem_count: number;
  applies_to_products: string[];
  status: string;
  mode: string;
  created_at: string;
}
