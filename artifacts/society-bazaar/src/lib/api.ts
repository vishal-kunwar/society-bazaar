const BASE = "/api";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(options?.headers as any ?? {}) };
  
  const clerk = (window as any).Clerk;
  if (clerk?.session) {
    try {
      const token = await clerk.session.getToken();
      if (token) {
        headers["Authorization"] = `Bearer ${token}`;
      }
    } catch (e) {
      console.error("Failed to get Clerk token", e);
    }
  }
  
  const res = await fetch(`${BASE}${path}`, {
    credentials: "include",
    headers,
    ...options,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error((body as { error?: string }).error ?? `HTTP ${res.status}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export interface Society {
  id: number;
  name: string;
  city: string;
  locality: string;
}

export interface Business {
  id: number;
  clerkUserId: string;
  ownerName: string;
  businessName: string;
  societyId: number;
  category: string;
  phone: string;
  whatsapp: string;
  description: string;
  imageUrl: string;
  status: "pending" | "approved" | "rejected" | "paused";
  createdAt: string;
  updatedAt: string;
  // Extended optional fields
  email?: string | null;
  yearsInBusiness?: number | null;
  tower?: string | null;
  flatNumber?: string | null;
  city?: string | null;
  alternatePhone?: string | null;
  instagram?: string | null;
  website?: string | null;
  priceRange?: string | null;
  servicesOffered?: string | null;
  coverImageUrl?: string | null;
  subscriptionPlan?: string;
  proValidUntil?: string | null;
  rejectionReason?: string | null;
}

export interface BusinessRow {
  business: Business;
  society: Society | null;
  avgRating: number;
  reviewCount: number;
  leadCount: number;
  reviews?: Review[];
  trialExpired?: boolean;
  daysRemaining?: number;
  activeDeal?: DailyDeal | null;
}

export interface Review {
  id: number;
  businessId: number;
  clerkUserId: string;
  reviewerName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface FeedPost {
  id: number;
  businessId: number;
  clerkUserId: string;
  title: string;
  body: string;
  imageUrl: string;
  createdAt: string;
}

export interface FeedPostRow {
  post: FeedPost;
  business: Business;
  society: Society | null;
}

export interface DailyDeal {
  id: number;
  businessId: number;
  clerkUserId: string;
  title: string;
  description: string;
  offerPrice?: string | null;
  views: number;
  whatsappClicks: number;
  startsAt: string;
  expiresAt: string;
  createdAt: string;
}

export interface DealRow {
  deal: DailyDeal;
  business: Business;
  society: Society | null;
}

export interface AdminDealRow {
  deal: DailyDeal;
  business: Business;
  society: Society | null;
  status: "scheduled" | "active" | "expired";
}

export interface FavouriteRow {
  fav: { id: number; clerkUserId: string; businessId: number; createdAt: string };
  business: Business;
  society: Society | null;
  avgRating: number;
  reviewCount: number;
  leadCount: number;
}

export interface SellerAnalytics {
  leadsThisMonth: number;
  totalLeads: number;
  repeatLeads: number;
  totalClicks?: number;
  avgRating: number;
  reviewCount: number;
  subscriptionStartDate: string;
}

export interface AdminStats {
  totalBusinesses: number;
  pendingBusinesses: number;
  approvedBusinesses: number;
  totalLeads: number;
  topCategories: { category: string; count: number }[];
  topBusinesses: { business: Business; leadCount: number }[];
}

export interface Product {
  id: number;
  businessId: number;
  name: string;
  description: string;
  image: string;
  price: string;
  category: string;
  featured: boolean;
  active: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

export const api = {
  societies: {
    list: (city?: string, locality?: string) => {
      const qs = new URLSearchParams();
      if (city) qs.set("city", city);
      if (locality) qs.set("locality", locality);
      return request<Society[]>(`/societies${qs.toString() ? `?${qs.toString()}` : ""}`);
    },
    findOrCreate: (name: string, city?: string, locality?: string) =>
      request<Society>("/societies/find-or-create", {
        method: "POST",
        body: JSON.stringify({ name, city, locality }),
      }),
  },
  businesses: {
    list: (params?: { societyId?: number; category?: string; city?: string; locality?: string }) => {
      const qs = new URLSearchParams();
      if (params?.societyId) qs.set("societyId", String(params.societyId));
      if (params?.category) qs.set("category", params.category);
      if (params?.city) qs.set("city", params.city);
      if (params?.locality) qs.set("locality", params.locality);
      return request<BusinessRow[]>(`/businesses?${qs}`);
    },
    get: (id: number) => request<BusinessRow>(`/businesses/${id}`),
    create: (data: Record<string, unknown>) =>
      request<Business>("/businesses", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: Record<string, unknown>) =>
      request<Business>(`/businesses/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    mine: () => request<BusinessRow[]>("/my-businesses"),
    getOwn: (id: number) => request<{ business: Business; society: Society | null }>(`/my-businesses/${id}`),
    pause: (id: number) =>
      request<Business>(`/businesses/${id}/pause`, { method: "PATCH" }),
    unpause: (id: number) =>
      request<Business>(`/businesses/${id}/unpause`, { method: "PATCH" }),
  },
  leads: {
    track: (businessId: number, source = "whatsapp") =>
      request("/leads", { method: "POST", body: JSON.stringify({ businessId, source }) }),
  },
  reviews: {
    create: (data: { businessId: number; reviewerName: string; rating: number; comment: string }) =>
      request<Review>("/reviews", { method: "POST", body: JSON.stringify(data) }),
  },
  feed: {
    list: (societyId?: number, city?: string) => {
      const qs = new URLSearchParams();
      if (societyId) qs.set("societyId", String(societyId));
      if (city) qs.set("city", city);
      const queryStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<FeedPostRow[]>(`/feed${queryStr}`);
    },
    create: (data: { businessId: number; title: string; body: string; imageUrl?: string }) =>
      request<FeedPost>("/feed", { method: "POST", body: JSON.stringify(data) }),
  },
  deals: {
    list: (city?: string) => {
      const qs = new URLSearchParams();
      if (city) qs.set("city", city);
      const queryStr = qs.toString() ? `?${qs.toString()}` : "";
      return request<DealRow[]>(`/deals${queryStr}`);
    },
    create: (data: { businessId: number; title: string; description: string; offerPrice?: string; startsAt: string; expiresAt: string }) =>
      request<DailyDeal>("/deals", { method: "POST", body: JSON.stringify(data) }),
    update: (id: number, data: { title: string; description: string; offerPrice?: string; startsAt: string; expiresAt: string }) =>
      request<DailyDeal>(`/deals/${id}`, { method: "PUT", body: JSON.stringify(data) }),
    end: (id: number) =>
      request<{ success: boolean; deal: DailyDeal }>(`/deals/${id}/end`, { method: "PATCH" }),
    trackView: (id: number) => request<{ success: boolean; views: number }>(`/deals/${id}/view`, { method: "POST" }),
    trackClick: (id: number) => request<{ success: boolean; whatsappClicks: number }>(`/deals/${id}/click`, { method: "POST" }),
  },
  favourites: {
    list: () => request<FavouriteRow[]>("/favourites"),
    ids: () => request<number[]>("/favourites/ids"),
    toggle: (businessId: number) =>
      request<{ saved: boolean }>("/favourites/toggle", { method: "POST", body: JSON.stringify({ businessId }) }),
  },
  analytics: {
    seller: () => request<SellerAnalytics>("/analytics/seller"),
  },
  admin: {
    login: (password: string) => request<{ token: string }>("/admin/login", { method: "POST", body: JSON.stringify({ password }) }),
    check: () => request<{ isAdmin: boolean }>("/admin/check"),
    stats: () => request<AdminStats>("/admin/stats"),
    businesses: (status?: string) => {
      const qs = status ? `?status=${status}` : "";
      return request<{ business: Business; society: Society | null }[]>(`/admin/businesses${qs}`);
    },
    updateStatus: (id: number, status: string, rejectionReason?: string) =>
      request(`/admin/businesses/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status, rejectionReason }),
      }),
    payments: () => request<any[]>("/admin/payments"),
    updatePayment: (id: number) => request(`/admin/payments/${id}/approve`, { method: "PATCH" }),
    deals: () => request<AdminDealRow[]>("/admin/deals"),
    endDeal: (id: number, reason?: string) =>
      request<{ success: boolean; deal: DailyDeal; reason: string | null }>(`/admin/deals/${id}`, {
        method: "DELETE",
        body: JSON.stringify({ reason }),
      }),
  },
  products: {
    list: (businessId: number) => request<Product[]>(`/businesses/${businessId}/products`),
    manage: (businessId: number) => request<Product[]>(`/businesses/${businessId}/products/manage`),
    create: (businessId: number, data: {
      name: string;
      description?: string;
      image?: string;
      price?: string;
      category?: string;
      featured?: boolean;
      active?: boolean;
    }) =>
      request<Product>(`/businesses/${businessId}/products`, {
        method: "POST",
        body: JSON.stringify(data),
      }),
    update: (productId: number, data: {
      name?: string;
      description?: string;
      image?: string;
      price?: string;
      category?: string;
      featured?: boolean;
      active?: boolean;
    }) =>
      request<Product>(`/products/${productId}`, {
        method: "PUT",
        body: JSON.stringify(data),
      }),
    delete: (productId: number) =>
      request<void>(`/products/${productId}`, { method: "DELETE" }),
    reorder: (businessId: number, productIds: number[]) =>
      request<Product[]>(`/businesses/${businessId}/products/reorder`, {
        method: "PATCH",
        body: JSON.stringify({ productIds }),
      }),
  },
  payments: {
    create: (data: { businessId: number; utrNumber: string }) =>
      request("/payments", { method: "POST", body: JSON.stringify(data) }),
  }
};

