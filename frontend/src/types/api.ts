export type UserRole = 'customer' | 'florist' | 'manager';

export interface User {
  id: number;
  profile_number: string;
  email: string;
  role: UserRole;
  first_name: string;
  last_name: string | null;
  phone: string | null;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface StoreInfo {
  name: string;
  legal_address: string;
  actual_address: string;
  working_hours: string;
  phone: string;
  inn: string;
  kpp: string | null;
  okpo: string | null;
  ogrn: string;
  bik: string;
  average_rating: number;
  reviews_count: number;
  updated_at: string;
}

export type ProductType = 'mono' | 'box' | 'basket' | 'single' | 'wrap' | 'accessory';
export type ProductStatus = 'draft' | 'published' | 'deleted';

export interface Product {
  id: number;
  title: string;
  slug: string;
  description: string;
  product_type: ProductType;
  flower_composition: string[];
  image_url: string;
  price: number;
  promo_price: number | null;
  effective_price: number;
  is_promo: boolean;
  is_ready: boolean;
  is_builder_component: boolean;
  stock_qty: number;
  in_stock: boolean;
  is_low_stock: boolean;
  status: ProductStatus;
  is_favorite: boolean;
  created_at: string;
  updated_at: string;
}

export interface CatalogResponse {
  total: number;
  available_flower_tags: string[];
  items: Product[];
}

export interface BuilderComponents {
  flowers: Product[];
  wraps: Product[];
  accessories: Product[];
}

export interface BuilderConfig {
  flowers: { product_id: number; quantity: number }[];
  wrap_product_id: number | null;
  accessories: { product_id: number; quantity: number }[];
  gift_note: string | null;
}

export interface BuilderPriceLine {
  product_id: number;
  title: string;
  product_type: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export interface BuilderPriceResult {
  title: string;
  lines: BuilderPriceLine[];
  gift_note: string | null;
  total_price: number;
}

export type OrderStatus = 'new' | 'in_progress' | 'ready' | 'completed' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'prepaid' | 'paid' | 'refunded' | 'partially_retained';

export interface OrderItem {
  id: number;
  item_type: 'product' | 'custom_bouquet';
  product_id: number | null;
  title_snapshot: string;
  image_snapshot: string | null;
  unit_price: number;
  quantity: number;
  line_total: number;
  custom_config: {
    lines?: BuilderPriceLine[];
    gift_note?: string | null;
  } | null;
}

export interface OrderEvent {
  id: number;
  actor_role: string;
  from_status: string | null;
  to_status: string;
  note: string | null;
  created_at: string;
}

export interface PaymentTx {
  id: number;
  amount: number;
  method: string;
  status: 'paid' | 'failed' | 'refunded';
  receipt_number: string | null;
  note: string | null;
  created_at: string;
}

export interface Order {
  id: number;
  order_number: string;
  user_id: number | null;
  guest_token: string | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  delivery_type: 'pickup' | 'delivery';
  delivery_address: string | null;
  desired_at: string;
  comment: string | null;
  status: OrderStatus;
  payment_option: 'prepayment' | 'full';
  payment_status: PaymentStatus;
  subtotal_amount: number;
  delivery_fee: number;
  total_amount: number;
  min_prepayment_amount: number;
  paid_amount: number;
  refund_amount: number;
  retained_amount: number;
  cancel_reason: string | null;
  has_review: boolean;
  created_at: string;
  updated_at: string;
  items: OrderItem[];
  events: OrderEvent[];
  payments: PaymentTx[];
}

export interface Promo {
  id: number;
  title: string;
  description: string;
  image_url: string | null;
  badge_text: string | null;
  status: 'draft' | 'published' | 'deleted';
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: number;
  order_id: number;
  user_id: number;
  author_name: string;
  rating: number;
  text: string;
  photo_url: string | null;
  can_delete: boolean;
  created_at: string;
}

export interface ReviewsResponse {
  average_rating: number;
  reviews_count: number;
  items: Review[];
}

export interface Complaint {
  id: number;
  user_id: number;
  author_name: string;
  target_type: 'product' | 'staff';
  product_id: number | null;
  product_title: string | null;
  reason: string;
  description: string;
  photo_url: string | null;
  status: 'new' | 'in_progress' | 'resolved';
  manager_comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface RestockRequest {
  id: number;
  product_id: number;
  product_title: string;
  current_stock_qty: number;
  requested_by: number;
  requested_by_name: string;
  approved_by: number | null;
  quantity: number;
  total_cost: number;
  comment: string | null;
  status: 'pending' | 'approved' | 'needs_revision' | 'rejected';
  decision_comment: string | null;
  invoice_number: string | null;
  created_at: string;
  updated_at: string;
}

export interface NotificationItem {
  id: number;
  notification_type: string;
  title: string;
  message: string;
  is_read: boolean;
  related_entity_type: string | null;
  related_entity_id: number | null;
  created_at: string;
}

export interface NotificationList {
  unread_count: number;
  items: NotificationItem[];
}

export interface NotificationPref {
  notification_type: string;
  enabled: boolean;
}

export const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  mono: 'Монобукет',
  box: 'В коробке',
  basket: 'В корзине',
  single: 'Цветы поштучно',
  wrap: 'Обёртка и лента',
  accessory: 'Аксессуар',
};

export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  new: 'Новый',
  in_progress: 'В работе',
  ready: 'Собран / Готов',
  completed: 'Получен',
  cancelled: 'Отменён',
};

export const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'Не оплачен',
  prepaid: 'Предоплата',
  paid: 'Оплачен',
  refunded: 'Возврат',
  partially_retained: 'Предоплата удержана',
};

export function formatRub(value: number): string {
  return new Intl.NumberFormat('ru-RU', {
    style: 'currency',
    currency: 'RUB',
    maximumFractionDigits: value % 1 === 0 ? 0 : 2,
  }).format(value);
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString('ru-RU', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
