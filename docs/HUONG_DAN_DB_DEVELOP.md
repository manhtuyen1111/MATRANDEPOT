# Hướng dẫn nối database test mới với nhánh `develop`

Cập nhật: 05/12/2026. Project develop: `mfyrbxkvnlewoxuvajie`. Database cũ `matran-test` **không dùng nữa**.
Mọi lệnh chạy trong **PowerShell** (hoặc Terminal của VS Code), tại thư mục:

```
D:\Projects\MATRANDEPOT\MATRANDEPOT
```

---

## Bước 0 — Lấy 3 thông tin của project mới

Vào https://supabase.com/dashboard → mở project mới.

| Cần lấy | Ở đâu | Ví dụ |
|---|---|---|
| **Project ref** | Project Settings → General → *Project ID* | `abcdxyzqwerty123` |
| **Project URL** | Project Settings → Data API (hoặc API) → *Project URL* | `https://abcdxyzqwerty123.supabase.co` |
| **Anon key** | Project Settings → API Keys → tab *Legacy API keys* → `anon` `public` (bắt đầu `eyJ`) | `eyJhbGciOi...` |
| **Mật khẩu database** | Mật khẩu bạn đặt lúc tạo project (quên → Project Settings → Database → *Reset database password*) | |

⚠️ **KHÔNG** dùng khóa `service_role` ở bất kỳ bước nào dưới đây (trừ Vault ở Bước 7).

---

## Bước 1 — Cài đặt Authentication

Dashboard → **Authentication → Sign In / Providers → Email**:
- **Tắt** *Confirm email*.
- *Minimum password length*: để **6**.
- Bấm **Save**.

---

## Bước 2 — Đăng nhập Supabase CLI (1 lần trên máy)

```powershell
cd D:\Projects\MATRANDEPOT\MATRANDEPOT
git switch develop
npx supabase login
```

Trình duyệt mở ra → bấm **Authorize** → quay lại PowerShell thấy *You are now logged in*.

---

## Bước 3 — Link project mới

Thay `mfyrbxkvnlewoxuvajie` bằng Project ID ở Bước 0:

```powershell
npx supabase link --project-ref mfyrbxkvnlewoxuvajie
```

- Hỏi *Enter your database password* → dán mật khẩu database (gõ không hiện chữ, cứ Enter).
- Thấy *Finished supabase link* là xong.

**Kiểm tra đã link đúng project mới:**

```powershell
npx supabase projects list
```

Dòng project mới có dấu **●** ở cột LINKED. Nếu dấu ● nằm ở `matran-test` cũ → chạy lại lệnh `link` với đúng ref.

---

## Bước 4 — Tạo toàn bộ bảng (chạy migration)

Xem trước danh sách sẽ chạy (cột *Remote* phải trống hết vì database mới):

```powershell
npx supabase migration list --linked
```

Chạy:

```powershell
npx supabase db push --linked
```

- Hiện danh sách 40 file `20261027000001_...` → `20261128000001_...` và hỏi `[Y/n]` → gõ **Y**.
- Chạy xong không có chữ `ERROR` là được. Chạy lại `migration list --linked`: cột Local và Remote giống nhau.

❗ Nếu báo lỗi: chụp màn hình gửi lại, **không** sửa tay trong SQL Editor.

---

## Bước 5 — Deploy 3 Edge Function

```powershell
npx supabase functions deploy admin-create-staff
npx supabase functions deploy admin-reset-password
npx supabase functions deploy purge-expired-photos
```

Kiểm tra: Dashboard → **Edge Functions** thấy đủ 3 hàm.

---

## Bước 6 — Tạo Admin đầu tiên

1. Dashboard → **Authentication → Users → Add user → Create new user**
   - Email: `admin@matrandepot.local`
   - Password: `<mật khẩu bạn chọn>::matran` — **bắt buộc** thêm `::matran` ở cuối.
     Ví dụ chọn `123456` → gõ `123456::matran`.
   - Tích **Auto Confirm User** → Create.
2. Dashboard → **SQL Editor → New query** → mở file `supabase/test-data/02_admin_dau_tien.sql` trong VS Code, copy toàn bộ, dán vào → **Run**.
   Kết quả cuối phải ra 1 dòng `admin | phamtuyenctt51@gmail.com | ADMIN` (gmail chỉ là liên hệ, đăng nhập vẫn bằng tên `admin`).
3. (Tùy chọn — chỉ cho database TEST) Dán và chạy `supabase/test-data/01_danh_muc_test.sql` để có danh mục mẫu.
   Production **không** chạy file này.

Trên app: đăng nhập tên **`admin`**, mật khẩu **`123456`** (không gõ `::matran`).

---

## Bước 7 — (Làm sau cũng được) Lịch xóa ảnh hết hạn

Dashboard → **Database → Vault → Add new secret**, thêm 2 secret:
- `project_url` = Project URL ở Bước 0
- `service_role_key` = khóa `service_role` dạng JWT (tab *Legacy API keys*, bắt đầu `eyJ`)

Rồi SQL Editor chạy:

```sql
create extension if not exists pg_net;
select cron.schedule('matran-purge-photos', '0 19 * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url') || '/functions/v1/purge-expired-photos',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'service_role_key'))
  );
$$);
```

---

## Bước 8 — Cho app trên máy dùng database mới

Trong thư mục `D:\Projects\MATRANDEPOT\MATRANDEPOT` tạo file **`.env.local`** (VS Code → New File), nội dung:

```
VITE_SUPABASE_URL=https://mfyrbxkvnlewoxuvajie.supabase.co
VITE_SUPABASE_ANON_KEY=<publishable key sb_publishable_... (hoặc anon key eyJ...)>
VITE_APP_ENV=develop
```

File này đã nằm trong `.gitignore` → không bị đưa lên GitHub.

Chạy thử:

```powershell
npm run dev
```

Mở http://localhost:5173 → đăng nhập `admin`. Màn hình không còn chữ Demo / dữ liệu mẫu là đã nối database.

---

## Bước 9 — Đưa bản `develop` lên web để test trên điện thoại (Vercel)

1. Nhánh `develop` phải có trên GitHub (agent push khi bạn đồng ý, hoặc bạn chạy `git push -u origin develop`).
2. Vercel → **Add New → Project** → chọn repo `MATRANDEPOT` → Framework **Vite** → Deploy.
3. Project → **Settings → Environment Variables**, thêm 2 biến (chọn môi trường **Preview** và **Production**):
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
4. **Settings → Git → Production Branch** đổi thành **`develop`** (giai đoạn test). Sau này lên thật đổi lại `main` + database production.
5. **Deployments → Redeploy**. Mỗi lần push `develop` Vercel tự build lại (~2 phút).

---

## Sau này lên production

Làm lại Bước 0 → 8 với **project Supabase production mới** (vùng Singapore, bật PITR), **không** chạy `01_danh_muc_test.sql`; merge `develop` → `main`; Vercel / Cloudflare Pages build `main` với biến môi trường production.

## Quy tắc

- Agent chỉ viết file migration; **bạn** chạy `db push`.
- Thứ tự khi có migration mới: **db push trước, deploy code sau**.
- Migration đã chạy thì không sửa; thay đổi viết thành file mới.
