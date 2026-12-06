// Cấu hình môi trường dùng chung — tách khỏi supabase.ts để không kéo supabase-js vào bundle khi chỉ cần kiểm tra chế độ
export const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
export const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

// 2026-12-06 (người dùng: "tạo dữ liệu test tất cả các mục để test"): link ...?demo=1 → mở BẢN DEMO (dữ liệu test đủ mọi mục,
//   lưu trên máy, KHÔNG đụng database) ngay cả khi bản build có cấu hình Supabase. Tắt ở môi trường production (VITE_APP_ENV=production).
export const isForcedDemo =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('demo') &&
  import.meta.env.VITE_APP_ENV !== 'production';

// Chưa cấu hình Supabase (hoặc ?demo=1) → chạy chế độ Local/Demo (DEC-010)
export const isSupabaseConfigured =
  !isForcedDemo &&
  Boolean(
    supabaseUrl &&
      supabaseAnonKey &&
      !supabaseUrl.includes('your-project-id') &&
      !supabaseAnonKey.includes('your-public-anon-key')
  );
