/**
 * Pure UI & routing helpers for StocksSense Authentication:
 * - Open-redirect safe callback sanitization
 * - Welcome transition query flag composition (`auth_welcome=1`)
 * - Actionable Indonesian OAuth error diagnostics
 * - Live Global Market Clock statuses (Jakarta IDX, Tokyo, London, New York)
 */

export const AUTH_WELCOME_PARAM = "auth_welcome";
export const AUTH_WELCOME_SESSION_KEY = "stocksense:auth-welcome-pending";

/**
 * Mencegah Open Redirect Attack: hanya mengizinkan path internal yang diawali tunggal "/".
 */
export function sanitizeCallbackPath(raw: string | null | undefined): string {
  if (!raw) return "/";
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.startsWith("/\\")) {
    return "/";
  }
  return trimmed;
}

/**
 * Menambahkan query `?auth_welcome=1` (atau `&auth_welcome=1`) ke callback URL internal
 * tanpa merusak parameter seperti `?mode=terminal&saham=BBCA`.
 */
export function appendWelcomeFlag(rawPath: string | null | undefined): string {
  const safePath = sanitizeCallbackPath(rawPath);
  const [pathOnly, hashPart] = safePath.split("#");
  const [pathname, queryPart] = pathOnly.split("?");
  const params = new URLSearchParams(queryPart || "");
  params.set(AUTH_WELCOME_PARAM, "1");
  const queryStr = params.toString();
  const hashSuffix = hashPart ? `#${hashPart}` : "";
  return `${pathname || "/"}?${queryStr}${hashSuffix}`;
}

export interface AuthErrorGuidance {
  title: string;
  detail: string;
  code?: string;
}

/**
 * Menerjemahkan kode error OAuth / Better Auth menjadi pesan ramah + solusi konkret
 * agar mudah didiagnosis bila user di perangkat lain mengalami gagal login.
 */
export function formatAuthErrorMessage(rawCode: string | null | undefined): AuthErrorGuidance | null {
  if (!rawCode) return null;
  const code = rawCode.trim().toLowerCase();
  if (!code) return null;

  if (code.includes("access_denied") || code.includes("cancel")) {
    return {
      title: "Otorisasi dibatalkan",
      detail: "Anda membatalkan permintaan izin akun. Klik tombol masuk lagi kapan pun Anda siap.",
      code,
    };
  }

  if (code.includes("state_mismatch") || code.includes("invalid_state") || code.includes("cookie")) {
    return {
      title: "Sesi browser terputus saat redirect",
      detail:
        "Jika Anda membuka tautan ini dari browser dalam aplikasi (WhatsApp/Instagram/Telegram), silakan buka langsung di Chrome atau Safari lalu coba masuk kembali.",
      code,
    };
  }

  if (code.includes("email_not_found") || code.includes("email")) {
    return {
      title: "Email akun tidak dapat dibaca",
      detail:
        "Pastikan akun GitHub/Google Anda memiliki alamat email utama yang terverifikasi, atau coba masuk menggunakan penyedia login lainnya.",
      code,
    };
  }

  if (code.includes("invalid_origin") || code.includes("origin")) {
    return {
      title: "Domain tidak cocok dengan konfigurasi",
      detail:
        "Pastikan Anda mengakses StocksSense melalui alamat domain produksi resmi, bukan tautan preview sementara.",
      code,
    };
  }

  return {
    title: "Proses autentikasi gagal",
    detail:
      "Terjadi kendala saat menghubungkan akun Anda. Coba ulangi di browser utama (Chrome/Safari) atau lanjutkan lewat Guest Mode.",
    code,
  };
}

export interface GlobalExchangeClockItem {
  id: "IDX" | "TSE" | "LSE" | "NYSE";
  city: string;
  exchange: string;
  lat: number;
  lon: number;
  localTime: string;
  isOpen: boolean;
  statusLabel: "Buka" | "Tutup";
}

interface ExchangeSchedule {
  id: GlobalExchangeClockItem["id"];
  city: string;
  exchange: string;
  lat: number;
  lon: number;
  timeZone: string;
  openMinute: number;
  closeMinute: number;
}

const EXCHANGE_SCHEDULES: ExchangeSchedule[] = [
  {
    id: "IDX",
    city: "Jakarta",
    exchange: "BEI",
    lat: -6.2088,
    lon: 106.8456,
    timeZone: "Asia/Jakarta",
    openMinute: 9 * 60,
    closeMinute: 16 * 60,
  },
  {
    id: "TSE",
    city: "Tokyo",
    exchange: "TSE",
    lat: 35.6762,
    lon: 139.6503,
    timeZone: "Asia/Tokyo",
    openMinute: 9 * 60,
    closeMinute: 15 * 60 + 30,
  },
  {
    id: "LSE",
    city: "London",
    exchange: "LSE",
    lat: 51.5072,
    lon: -0.1276,
    timeZone: "Europe/London",
    openMinute: 8 * 60,
    closeMinute: 16 * 60 + 30,
  },
  {
    id: "NYSE",
    city: "New York",
    exchange: "NYSE",
    lat: 40.7128,
    lon: -74.006,
    timeZone: "America/New_York",
    openMinute: 9 * 60 + 30,
    closeMinute: 16 * 60,
  },
];

function getTimeZoneClockParts(date: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const weekday = parts.find((p) => p.type === "weekday")?.value || "Mon";
  const rawHour = Number(parts.find((p) => p.type === "hour")?.value ?? 0);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
  const isWeekend = weekday === "Sat" || weekday === "Sun";
  const totalMinutes = hour * 60 + minute;
  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return { isWeekend, totalMinutes, localTime: `${hh}:${mm}` };
}

/**
 * Menghitung status buka/tutup & jam lokal real-time untuk 4 bursa dunia utama
 * agar selaras secara visual dengan Bumi 3D Siang–Malam Real-Time di halaman /login.
 */
export function getGlobalMarketClockStatuses(now: Date = new Date()): GlobalExchangeClockItem[] {
  return EXCHANGE_SCHEDULES.map((ex) => {
    const { isWeekend, totalMinutes, localTime } = getTimeZoneClockParts(now, ex.timeZone);
    const isOpen = !isWeekend && totalMinutes >= ex.openMinute && totalMinutes < ex.closeMinute;
    return {
      id: ex.id,
      city: ex.city,
      exchange: ex.exchange,
      lat: ex.lat,
      lon: ex.lon,
      localTime,
      isOpen,
      statusLabel: isOpen ? "Buka" : "Tutup",
    };
  });
}
