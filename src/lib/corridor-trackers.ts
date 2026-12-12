/**
 * Deterministic Physical-to-IDX Corridor Registry, Open-Data Parsers & 2-Link Causal Theme Resolver.
 * Menghubungkan jalur maritim strategis, hub industri/komoditas Indonesia, dan sinyal agensi terbuka
 * (BMKG, GDACS, Open-Meteo Marine, opsional NASA FIRMS) ke emiten BEI secara terstruktur & epistemic-safe.
 */

import { createEpistemicMeta, type EpistemicMeta } from "@/lib/epistemic";
import { haversineKm, type GeoPoint } from "@/lib/globe-math";
import type { GlobalMarketId } from "@/lib/global-markets";
import type { GlobalNewsPinId } from "@/lib/global-news";
import type { MarketTickerItem } from "@/types/market";

export type CorridorKind = "maritime" | "commodity" | "digital_ai";
export type CorridorAlertStatus = "normal" | "elevated" | "disrupted";
export type PhysicalRiskSource = "bmkg" | "gdacs" | "open_meteo_marine" | "nasa_firms";
export type PhysicalRiskSeverity = "info" | "elevated" | "critical";
export type CausalTickerRole = "TAILWIND" | "HEADWIND" | "WATCH";

export type ThemeCausalId =
  | "ai_datacentre_ri"
  | "nickel_downstream_smelter"
  | "energy_hormuz_shipping"
  | "coal_mahakam_barging"
  | "cpo_sumatra_thermal"
  | "copper_gold_gresik";

export interface CorridorTickerImpact {
  ticker: string;
  role: CausalTickerRole;
  channel: string;
}

export interface StrategicCorridor {
  id: string;
  themeId: ThemeCausalId;
  name: string;
  shortLabel: string;
  kind: CorridorKind;
  chokepointLat: number;
  chokepointLon: number;
  waypoints: readonly GeoPoint[];
  linkedMarketHubIds: readonly GlobalMarketId[];
  linkedNewsPinIds: readonly GlobalNewsPinId[];
  affectedTickers: readonly CorridorTickerImpact[];
  causalSummary: string;
}

export interface PhysicalAssetHub {
  id: string;
  name: string;
  shortLabel: string;
  regionLabel: string;
  kind: CorridorKind | "chokepoint";
  lat: number;
  lon: number;
  corridorId: string;
  themeId: ThemeCausalId;
  tickers: readonly string[];
  summary: string;
}

export interface MarineCheckpointDef {
  id: string;
  name: string;
  shortLabel: string;
  lat: number;
  lon: number;
  corridorId: string;
  affectedTickers: readonly string[];
}

export interface MarineCheckpointReading {
  id: string;
  name: string;
  shortLabel: string;
  lat: number;
  lon: number;
  corridorId: string;
  waveHeightMeters: number | null;
  windWaveMeters: number | null;
  severity: PhysicalRiskSeverity;
  observedAtIso: string;
  observedWib: string;
  affectedTickers: readonly string[];
  epistemic: EpistemicMeta;
}

export interface PhysicalRiskEvent {
  id: string;
  source: PhysicalRiskSource;
  category: "earthquake" | "cyclone_flood" | "marine_wave" | "thermal_hotspot";
  severity: PhysicalRiskSeverity;
  title: string;
  regionLabel: string;
  lat: number;
  lon: number;
  observedAtIso: string;
  observedWib: string;
  metricLabel: string;
  nearestHubId?: string;
  nearestHubName?: string;
  distanceKm?: number;
  corridorId?: string;
  affectedTickers: readonly string[];
  sourceUrl?: string;
  epistemic: EpistemicMeta;
}

export interface PhysicalSourceStatuses {
  bmkg: EpistemicMeta;
  gdacs: EpistemicMeta;
  marine: EpistemicMeta;
  firms: EpistemicMeta;
}

export interface PhysicalFeedsSnapshot {
  corridors: readonly StrategicCorridor[];
  hubs: readonly PhysicalAssetHub[];
  events: PhysicalRiskEvent[];
  marineCheckpoints: MarineCheckpointReading[];
  sourceStatuses: PhysicalSourceStatuses;
  activeCorridorAlerts: Record<string, CorridorAlertStatus>;
  timestamp: string;
  isFallback: boolean;
}

export interface ThemeCausalChain {
  id: ThemeCausalId;
  title: string;
  shortLabel: string;
  corridorId: string;
  link1Label: string;
  link1Detail: string;
  link2Label: string;
  link2Detail: string;
  macroDrivers: readonly string[];
  tickers: readonly CorridorTickerImpact[];
}

export interface EvaluatedThemeCausalRow extends ThemeCausalChain {
  statusLabel: "Katalis Aktif" | "Waspada Fisik" | "Baseline Struktural";
  tone: "emerald" | "amber" | "teal";
  liveMacroSignalText: string;
  livePhysicalSignalText: string;
  matchedEventsCount: number;
  epistemic: EpistemicMeta;
  secondaryEpistemic?: EpistemicMeta;
}

export const STRATEGIC_CORRIDORS: readonly StrategicCorridor[] = [
  {
    id: "malacca_strait",
    themeId: "energy_hormuz_shipping",
    name: "Selat Malaka & Koridor Dagang Asia Timur",
    shortLabel: "Malaka",
    kind: "maritime",
    chokepointLat: 2.5,
    chokepointLon: 101.2,
    waypoints: [
      { lat: -6.05, lon: 105.85 },
      { lat: 1.22, lon: 103.85 },
      { lat: 2.5, lon: 101.2 },
      { lat: 5.8, lon: 97.6 },
      { lat: 10.6, lon: 112.8 },
      { lat: 22.28, lon: 114.16 },
      { lat: 31.23, lon: 121.47 },
    ],
    linkedMarketHubIds: ["ID", "SG", "HK", "CN"],
    linkedNewsPinIds: ["ID", "CN"],
    affectedTickers: [
      { ticker: "SMDR", role: "TAILWIND", channel: "Tarif kontainer & utilisasi rute intra-Asia" },
      { ticker: "AKRA", role: "WATCH", channel: "Distribusi BBM industri & pelabuhan Java Integrated" },
      { ticker: "TLKM", role: "WATCH", channel: "Kabel laut internasional Jakarta–Batam–Singapura" },
    ],
    causalSummary:
      "Arus kargo Asia Timur–Singapura–Jakarta melintasi Selat Malaka; kepadatan & kondisi gelombang memengaruhi tarif freight SMDR serta arus bahan bakar AKRA.",
  },
  {
    id: "hormuz_persian_gulf",
    themeId: "energy_hormuz_shipping",
    name: "Selat Hormuz & Rute Pasokan Energi Teluk",
    shortLabel: "Hormuz",
    kind: "maritime",
    chokepointLat: 26.56,
    chokepointLon: 56.25,
    waypoints: [
      { lat: 26.56, lon: 56.25 },
      { lat: 24.4, lon: 59.5 },
      { lat: 15.8, lon: 65.2 },
      { lat: 6.2, lon: 78.8 },
      { lat: 3.4, lon: 95.6 },
      { lat: -6.05, lon: 105.85 },
      { lat: -6.21, lon: 106.85 },
    ],
    linkedMarketHubIds: ["ID", "SG", "UK", "DE"],
    linkedNewsPinIds: ["ME", "EU", "ID"],
    affectedTickers: [
      { ticker: "MEDC", role: "TAILWIND", channel: "Kenaikan harga minyak Brent mendongkrak ASP hulu migas" },
      { ticker: "ADRO", role: "TAILWIND", channel: "Substitusi energi termal saat pasokan LNG/minyak ketat" },
      { ticker: "SMDR", role: "TAILWIND", channel: "Premi asuransi & rerouting tanker mengangkat tarif angkut" },
      { ticker: "ELSA", role: "WATCH", channel: "Belanja jasa pengeboran & seismik domestik naik" },
    ],
    causalSummary:
      "Chokepoint ~20% pasokan minyak laut dunia; eskalasi di Selat Hormuz menaikkan premi Brent, margin migas MEDC, serta tarif shipping SMDR.",
  },
  {
    id: "bab_el_mandeb",
    themeId: "energy_hormuz_shipping",
    name: "Bab el-Mandeb & Jalur Suez–Samudra Hindia",
    shortLabel: "Laut Merah",
    kind: "maritime",
    chokepointLat: 12.58,
    chokepointLon: 43.33,
    waypoints: [
      { lat: 12.58, lon: 43.33 },
      { lat: 11.8, lon: 49.5 },
      { lat: 7.4, lon: 68.0 },
      { lat: 2.2, lon: 86.5 },
      { lat: -6.05, lon: 105.85 },
    ],
    linkedMarketHubIds: ["UK", "DE", "ID"],
    linkedNewsPinIds: ["ME", "EU", "ID"],
    affectedTickers: [
      { ticker: "SMDR", role: "TAILWIND", channel: "Pengalihan rute Eropa–Asia menambah ton-mile kapal" },
      { ticker: "MEDC", role: "WATCH", channel: "Premi geopolitik minyak mentah menopang harga realisasi" },
    ],
    causalSummary:
      "Gangguan keamanan Laut Merah memperpanjang pelayaran Asia–Eropa via Tanjung Harapan dan menjaga tarif angkut laut tetap tinggi.",
  },
  {
    id: "makassar_mahakam_coal",
    themeId: "coal_mahakam_barging",
    name: "Selat Makassar & Jalur Tongkang Batu Bara",
    shortLabel: "Makassar",
    kind: "commodity",
    chokepointLat: -1.2,
    chokepointLon: 117.8,
    waypoints: [
      { lat: -0.5, lon: 117.15 },
      { lat: -1.6, lon: 117.9 },
      { lat: -3.45, lon: 115.65 },
      { lat: -6.3, lon: 112.9 },
      { lat: -6.21, lon: 106.85 },
    ],
    linkedMarketHubIds: ["ID", "CN", "JP", "KR"],
    linkedNewsPinIds: ["ID", "CN", "JP"],
    affectedTickers: [
      { ticker: "ADRO", role: "TAILWIND", channel: "Kelancaran barging Muara Sungai Kalimantan ke vessel ekspor" },
      { ticker: "ITMG", role: "TAILWIND", channel: "Kualitas kalori tinggi & pengiriman stabil ke Asia Utara" },
      { ticker: "PTBA", role: "WATCH", channel: "Permintaan listrik domestik & ekspor regional" },
    ],
    causalSummary:
      "Tinggi gelombang Selat Makassar & curah hujan Kalimantan langsung memengaruhi ritme muat tongkang batu bara ekspor ke Tiongkok dan Jepang.",
  },
  {
    id: "java_batam_ai_backbone",
    themeId: "ai_datacentre_ri",
    name: "Koridor AI Datacentre Jakarta–Cikarang–Batam",
    shortLabel: "AI DC RI",
    kind: "digital_ai",
    chokepointLat: 1.08,
    chokepointLon: 104.03,
    waypoints: [
      { lat: -6.21, lon: 106.85 },
      { lat: -3.2, lon: 106.3 },
      { lat: 1.08, lon: 104.03 },
      { lat: 1.29, lon: 103.85 },
    ],
    linkedMarketHubIds: ["ID", "SG", "US"],
    linkedNewsPinIds: ["ID", "US"],
    affectedTickers: [
      { ticker: "DCII", role: "TAILWIND", channel: "Ekspansi kapasitas Tier-IV & beban rak AI hyperscaler" },
      { ticker: "TLKM", role: "TAILWIND", channel: "Backbone serat optik & ekspansi NeutraDC Cikarang–Batam" },
      { ticker: "ISAT", role: "TAILWIND", channel: "Kemitraan GPU-as-a-Service & AI sovereignty RI" },
      { ticker: "EXCL", role: "WATCH", channel: "Pertumbuhan traffic data korporasi & fixed-mobile" },
    ],
    causalSummary:
      "Spillover keterbatasan lahan & listrik Singapura mendorong pembangunan AI datacentre di Batam–Cikarang–Jakarta dengan backbone kabel laut SG–ID.",
  },
  {
    id: "sulawesi_halmahera_nickel",
    themeId: "nickel_downstream_smelter",
    name: "Koridor Smelter Nikel Morowali–Weda Bay",
    shortLabel: "Nikel RI",
    kind: "commodity",
    chokepointLat: -2.83,
    chokepointLon: 122.16,
    waypoints: [
      { lat: 0.48, lon: 127.89 },
      { lat: -1.1, lon: 125.1 },
      { lat: -2.83, lon: 122.16 },
      { lat: -5.2, lon: 119.3 },
      { lat: -7.15, lon: 112.65 },
    ],
    linkedMarketHubIds: ["ID", "CN", "KR"],
    linkedNewsPinIds: ["ID", "CN"],
    affectedTickers: [
      { ticker: "NCKL", role: "TAILWIND", channel: "Integrasi tambang–smelter HPAL/RKEF Pulau Obi & Maluku Utara" },
      { ticker: "INCO", role: "TAILWIND", channel: "Proyek ekspansi matte & HPAL Sorowako–Pomalaa" },
      { ticker: "MDKA", role: "WATCH", channel: "Rantai pasok bahan baku baterai & smelter nikel-tembaga" },
      { ticker: "ANTM", role: "WATCH", channel: "Penjualan bijih nikel domestik & hilirisasi BUMN" },
    ],
    causalSummary:
      "Jantung rantai pasok nikel baterai EV global di Sulawesi & Halmahera; sensitif terhadap gangguan seismik/cuaca, kuota RKAB, serta demand baterai Tiongkok.",
  },
];

export const PHYSICAL_ASSET_HUBS: readonly PhysicalAssetHub[] = [
  {
    id: "jkt_cikarang_dc",
    name: "Jakarta–Cikarang AI & Telco Hub",
    shortLabel: "Cikarang DC",
    regionLabel: "Jawa Barat & DKI",
    kind: "digital_ai",
    lat: -6.21,
    lon: 106.85,
    corridorId: "java_batam_ai_backbone",
    themeId: "ai_datacentre_ri",
    tickers: ["DCII", "TLKM", "ISAT", "TOWR"],
    summary: "Pusat kampus datacentre hyperscale Cikarang–Jakarta dan titik pendaratan kabel optik utama RI.",
  },
  {
    id: "batam_nongsa_dc",
    name: "Batam Nongsa Digital Corridor",
    shortLabel: "Batam DC",
    regionLabel: "Kepulauan Riau",
    kind: "digital_ai",
    lat: 1.08,
    lon: 104.03,
    corridorId: "java_batam_ai_backbone",
    themeId: "ai_datacentre_ri",
    tickers: ["DCII", "TLKM", "ISAT"],
    summary: "Kawasan Ekonomi Khusus digital limpahan kapasitas AI datacentre dari Singapura.",
  },
  {
    id: "morowali_nickel",
    name: "Morowali & Konawe Nickel Processing",
    shortLabel: "Morowali",
    regionLabel: "Sulawesi Tengah & Tenggara",
    kind: "commodity",
    lat: -2.83,
    lon: 122.16,
    corridorId: "sulawesi_halmahera_nickel",
    themeId: "nickel_downstream_smelter",
    tickers: ["INCO", "MDKA", "MBMA", "NCKL"],
    summary: "Klaster smelter nikel RKEF/HPAL terbesar Asia Tenggara untuk bahan baku baterai EV.",
  },
  {
    id: "weda_bay_nickel",
    name: "Weda Bay Nickel Industrial Hub",
    shortLabel: "Weda Bay",
    regionLabel: "Halmahera, Maluku Utara",
    kind: "commodity",
    lat: 0.48,
    lon: 127.89,
    corridorId: "sulawesi_halmahera_nickel",
    themeId: "nickel_downstream_smelter",
    tickers: ["NCKL", "ANTM"],
    summary: "Kawasan industri nikel terpadu Maluku Utara yang menyuplai MHP & feronikel ekspor.",
  },
  {
    id: "kutai_mahakam_coal",
    name: "Kutai / Mahakam Coal Barging Basin",
    shortLabel: "Mahakam",
    regionLabel: "Kalimantan Timur",
    kind: "commodity",
    lat: -0.5,
    lon: 117.15,
    corridorId: "makassar_mahakam_coal",
    themeId: "coal_mahakam_barging",
    tickers: ["ADRO", "ITMG"],
    summary: "Alur muat tongkang batu bara utama Kalimantan Timur menuju Selat Makassar.",
  },
  {
    id: "kalsel_coal",
    name: "Kalimantan Selatan Coal Basin",
    shortLabel: "Kalsel Coal",
    regionLabel: "Kalimantan Selatan",
    kind: "commodity",
    lat: -3.45,
    lon: 115.65,
    corridorId: "makassar_mahakam_coal",
    themeId: "coal_mahakam_barging",
    tickers: ["ADRO", "PTBA", "ITMG"],
    summary: "Sentra produksi batu bara termal & terminal muat ekspor Laut Jawa–Makassar.",
  },
  {
    id: "riau_jambi_cpo",
    name: "Sabuk Perkebunan CPO Riau–Jambi",
    shortLabel: "CPO Sumatra",
    regionLabel: "Riau & Jambi",
    kind: "commodity",
    lat: 0.51,
    lon: 101.45,
    corridorId: "malacca_strait",
    themeId: "cpo_sumatra_thermal",
    tickers: ["AALI", "LSIP", "TAPG", "DSNG"],
    summary: "Jalur perkebunan kelapa sawit inti yang sensitif terhadap anomali El-Nino dan hotspot kemarau.",
  },
  {
    id: "sumbawa_gresik_copper",
    name: "Batu Hijau & Smelter Gresik",
    shortLabel: "Sumbawa–Gresik",
    regionLabel: "NTB & Jawa Timur",
    kind: "commodity",
    lat: -8.96,
    lon: 116.87,
    corridorId: "makassar_mahakam_coal",
    themeId: "copper_gold_gresik",
    tickers: ["AMMN", "ANTM", "MDKA"],
    summary: "Koridor konsentrat tembaga-emas NTB dan pemurnian katoda smelter terintegrasi Jawa Timur.",
  },
  {
    id: "selat_malaka_choke",
    name: "Chokepoint Selat Malaka",
    shortLabel: "Selat Malaka",
    regionLabel: "Sumatra–Malaysia",
    kind: "chokepoint",
    lat: 2.5,
    lon: 101.2,
    corridorId: "malacca_strait",
    themeId: "energy_hormuz_shipping",
    tickers: ["SMDR", "AKRA"],
    summary: "Jalur pelayaran tersibuk penghubung Samudra Hindia, Indonesia, Singapura, dan Asia Timur.",
  },
  {
    id: "selat_hormuz_choke",
    name: "Chokepoint Selat Hormuz",
    shortLabel: "Selat Hormuz",
    regionLabel: "Teluk Persia",
    kind: "chokepoint",
    lat: 26.56,
    lon: 56.25,
    corridorId: "hormuz_persian_gulf",
    themeId: "energy_hormuz_shipping",
    tickers: ["MEDC", "ADRO", "SMDR", "AKRA"],
    summary: "Gerbang utama ekspor minyak mentah & LNG Teluk Persia ke pasar Asia.",
  },
];

export const MARINE_CHECKPOINTS: readonly MarineCheckpointDef[] = [
  {
    id: "marine_malacca",
    name: "Selat Malaka",
    shortLabel: "Malaka",
    lat: 2.5,
    lon: 101.2,
    corridorId: "malacca_strait",
    affectedTickers: ["SMDR", "AKRA"],
  },
  {
    id: "marine_sunda",
    name: "Selat Sunda",
    shortLabel: "Sunda",
    lat: -6.05,
    lon: 105.85,
    corridorId: "hormuz_persian_gulf",
    affectedTickers: ["SMDR", "AKRA", "ASII"],
  },
  {
    id: "marine_makassar",
    name: "Selat Makassar (Mahakam)",
    shortLabel: "Makassar",
    lat: -1.2,
    lon: 117.8,
    corridorId: "makassar_mahakam_coal",
    affectedTickers: ["ADRO", "ITMG", "PTBA"],
  },
  {
    id: "marine_hormuz",
    name: "Selat Hormuz",
    shortLabel: "Hormuz",
    lat: 26.56,
    lon: 56.25,
    corridorId: "hormuz_persian_gulf",
    affectedTickers: ["MEDC", "SMDR"],
  },
];

export const THEME_CAUSAL_CHAINS: readonly ThemeCausalChain[] = [
  {
    id: "ai_datacentre_ri",
    title: "AI Datacentre & Fiber Backbone RI",
    shortLabel: "AI DC RI",
    corridorId: "java_batam_ai_backbone",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Limpahan permintaan kapasitas AI/cloud Singapura ke Jakarta–Cikarang–Batam + sentimen belanja modal teknologi global (S&P 500 / US 10Y).",
    link2Label: "Link 2 · Transmisi Pendapatan BEI",
    link2Detail:
      "Kenaikan utilisasi rak daya tinggi, kontrak kolokasi jangka panjang, dan trafik konektivitas serat optik lintas-batas.",
    macroDrivers: ["SP500", "US_10Y"],
    tickers: [
      { ticker: "DCII", role: "TAILWIND", channel: "Operator data center Tier-IV ekspansi kapasitas hyperscale" },
      { ticker: "TLKM", role: "TAILWIND", channel: "Ekspansi NeutraDC & monopoli backbone serat optik nasional" },
      { ticker: "ISAT", role: "TAILWIND", channel: "Ekspansi AI cloud sovereign & infrastruktur GPU domestik" },
      { ticker: "EXCL", role: "WATCH", channel: "Monetisasi trafik data B2B & sinergi jaringan tetap" },
    ],
  },
  {
    id: "nickel_downstream_smelter",
    title: "Hilirisasi Nikel & Smelter Sulawesi–Halmahera",
    shortLabel: "Nikel & Smelter",
    corridorId: "sulawesi_halmahera_nickel",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Operasional klaster HPAL/RKEF di Morowali & Weda Bay, pemantauan gempa BMKG Sulawesi–Maluku, serta pergerakan USD/IDR & DXY.",
    link2Label: "Link 2 · Transmisi Margin BEI",
    link2Detail:
      "Pendapatan ekspor matte/MHP berbasis USD menguat saat Rupiah melemah, namun gangguan logistik smelter atau biaya energi menekan margin tunai.",
    macroDrivers: ["USD_IDR", "DXY"],
    tickers: [
      { ticker: "MDKA", role: "WATCH", channel: "Integrasi proyek tembaga–emas & hilirisasi baterai nikel" },
      { ticker: "NCKL", role: "TAILWIND", channel: "Biaya produksi terintegrasi rendah & output HPAL Pulau Obi" },
      { ticker: "INCO", role: "TAILWIND", channel: "Penjualan nikel matte berpatokan USD & ekspansi HPAL" },
      { ticker: "ANTM", role: "WATCH", channel: "Pasokan bijih domestik & eksposur campuran emas–nikel" },
    ],
  },
  {
    id: "energy_hormuz_shipping",
    title: "Energi, Selat Hormuz & Rantai Shipping",
    shortLabel: "Energi & Shipping",
    corridorId: "hormuz_persian_gulf",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Premi risiko pasokan energi di Selat Hormuz & Laut Merah, kondisi gelombang Selat Malaka, dan lonjakan harga minyak Brent.",
    link2Label: "Link 2 · Transmisi Laba BEI",
    link2Detail:
      "Realisasi harga jual minyak/gas (ASP) produsen hulu naik langsung, sementara tarif sewa kapal & rute memanjang menopang emiten pelayaran.",
    macroDrivers: ["BRENT", "USD_IDR"],
    tickers: [
      { ticker: "MEDC", role: "TAILWIND", channel: "Sensitivitas tinggi laba hulu migas terhadap reli Brent" },
      { ticker: "ADRO", role: "TAILWIND", channel: "Kenaikan permintaan substitusi energi termal & kas USD" },
      { ticker: "SMDR", role: "TAILWIND", channel: "Tarif freight & utilisasi rute pelayaran regional menguat" },
      { ticker: "AKRA", role: "WATCH", channel: "Volume distribusi BBM industri dengan mekanisme pass-through" },
    ],
  },
  {
    id: "coal_mahakam_barging",
    title: "Batu Bara & Jalur Tongkang Mahakam",
    shortLabel: "Batu Bara RI",
    corridorId: "makassar_mahakam_coal",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Tinggi gelombang Selat Makassar (Open-Meteo Marine), potensi siklon regional, dan harga batu bara acuan (COAL).",
    link2Label: "Link 2 · Transmisi Pengapalan BEI",
    link2Detail:
      "Gelombang rendah menjaga kelancaran siklus tongkang ke kapal induk (transshipment), melindungi volume ekspor & kapasitas dividen.",
    macroDrivers: ["COAL", "USD_IDR"],
    tickers: [
      { ticker: "ADRO", role: "TAILWIND", channel: "Biaya tambang rendah & dividen tinggi berdenominasi USD" },
      { ticker: "ITMG", role: "TAILWIND", channel: "Eksposur harga spot batu bara kalori tinggi Kalimantan Timur" },
      { ticker: "PTBA", role: "WATCH", channel: "Kombinasi DMO domestik & peluang ekspor saat harga naik" },
    ],
  },
  {
    id: "cpo_sumatra_thermal",
    title: "Sabuk CPO Sumatra & Risiko Hotspot Termal",
    shortLabel: "CPO & Iklim",
    corridorId: "malacca_strait",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Pemantauan hotspot/kekeringan El-Nino Sumatra–Kalimantan (NASA FIRMS opsional) serta arah USD/IDR & Brent (mandat biodiesel).",
    link2Label: "Link 2 · Transmisi Harga & Output BEI",
    link2Detail:
      "Risiko cuaca kering memperketat suplai global sehingga mendorong harga CPO, sementara kebun usia prima meraup selisih kurs USD.",
    macroDrivers: ["USD_IDR", "BRENT"],
    tickers: [
      { ticker: "AALI", role: "WATCH", channel: "Korelasi harga CPO global & beban peremajaan kebun" },
      { ticker: "LSIP", role: "WATCH", channel: "Posisi kas bersih kuat & leverage ke harga CPO spot" },
      { ticker: "TAPG", role: "TAILWIND", channel: "Profil usia tanaman muda produktif di Kalimantan–Sumatra" },
      { ticker: "DSNG", role: "TAILWIND", channel: "Efisiensi yield TBS & pendapatan berbasis USD" },
    ],
  },
  {
    id: "copper_gold_gresik",
    title: "Tembaga, Emas & Smelter Sumbawa–Gresik",
    shortLabel: "Tembaga & Emas",
    corridorId: "makassar_mahakam_coal",
    link1Label: "Link 1 · Sinyal Fisik & Makro",
    link1Detail:
      "Aktivitas tambang NTB & smelter katoda Gresik, pantauan seismik busur Sunda (BMKG), serta harga Emas (GOLD) dan US 10Y.",
    link2Label: "Link 2 · Transmisi Margin BEI",
    link2Detail:
      "Reli emas global sebagai lindung nilai inflasi/geopolitik mendongkrak margin penjualan logam mulia dan produk sampingan smelter.",
    macroDrivers: ["GOLD", "US_10Y"],
    tickers: [
      { ticker: "AMMN", role: "TAILWIND", channel: "Produksi konsentrat tembaga-emas & integrasi smelter NTB" },
      { ticker: "ANTM", role: "TAILWIND", channel: "Volume emas logam mulia ritel & margin perdagangan fisik" },
      { ticker: "MDKA", role: "TAILWIND", channel: "Eksposur tambang emas Tujuh Bukit & proyek tembaga" },
    ],
  },
];

export function isValidCoordinate(lat: unknown, lon: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lon === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

export function sanitizeExternalHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return undefined;
  } catch {
    return undefined;
  }
}

export function sanitizePlainText(raw: unknown, maxLen: number = 140): string {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/<[^>]*>/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function truncateAtWord(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen).trim();
  const lastSpace = sliced.lastIndexOf(" ");
  if (lastSpace >= Math.floor(maxLen * 0.55)) {
    return sliced.slice(0, lastSpace).trim();
  }
  return sliced;
}

/**
 * Produces a concise, non-ambiguous screen label for live physical risk events so
 * live BMKG/GDACS/Marine beacons never mimic static asset hub names (e.g. "Sumbawa-Gresik").
 */
export function formatPhysicalEventPinLabel(ev: PhysicalRiskEvent): string {
  if (ev.source === "bmkg") {
    const cleanedRegion = ev.regionLabel
      .replace(/^\d+\s*km\s+[a-z-]+\s+/i, "")
      .replace(/\s*\([^)]*\)/g, "")
      .trim();
    const place = truncateAtWord(cleanedRegion || "Indonesia", 14);
    return `Gempa ${place}`;
  }
  if (ev.source === "open_meteo_marine") {
    const shortArea = ev.regionLabel
      .replace(/^Selat\s+/i, "")
      .replace(/\s*\([^)]*\)/g, "")
      .trim();
    return `Ombak ${truncateAtWord(shortArea || "Laut", 12)}`;
  }
  if (ev.source === "nasa_firms") {
    const firstPart = ev.regionLabel.split(/[–-]/)[0]?.trim() || "RI";
    return `Hotspot ${truncateAtWord(firstPart, 11)}`;
  }
  const gdacsText = truncateAtWord(ev.regionLabel || ev.title, 16);
  return gdacsText || "Peringatan GDACS";
}

export function formatIsoToWib(isoDate: string): string {
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return "Terkini";
  try {
    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
        .format(d)
        .replace(":", ".") + " WIB"
    );
  } catch {
    return "Terkini";
  }
}

function findNearestHub(lat: number, lon: number, maxDistanceKm: number): {
  hub: PhysicalAssetHub;
  distanceKm: number;
} | null {
  let best: { hub: PhysicalAssetHub; distanceKm: number } | null = null;
  for (const hub of PHYSICAL_ASSET_HUBS) {
    const dist = haversineKm(lat, lon, hub.lat, hub.lon);
    if (dist <= maxDistanceKm && (!best || dist < best.distanceKm)) {
      best = { hub, distanceKm: Math.round(dist) };
    }
  }
  return best;
}

function parseBmkgLatLon(raw: Record<string, unknown>): { lat: number; lon: number } | null {
  const coordsRaw = typeof raw.Coordinates === "string" ? raw.Coordinates.trim() : "";
  if (coordsRaw.includes(",")) {
    const [latStr, lonStr] = coordsRaw.split(",");
    const lat = Number(latStr);
    const lon = Number(lonStr);
    if (isValidCoordinate(lat, lon)) return { lat, lon };
  }

  const lintang = typeof raw.Lintang === "string" ? raw.Lintang.trim().toUpperCase() : "";
  const bujur = typeof raw.Bujur === "string" ? raw.Bujur.trim().toUpperCase() : "";
  const latVal = parseFloat(lintang);
  const lonVal = parseFloat(bujur);
  if (!Number.isFinite(latVal) || !Number.isFinite(lonVal)) return null;

  const lat = lintang.includes("LS") || lintang.includes("S") ? -Math.abs(latVal) : Math.abs(latVal);
  const lon = bujur.includes("BB") || bujur.includes("W") ? -Math.abs(lonVal) : Math.abs(lonVal);
  return isValidCoordinate(lat, lon) ? { lat, lon } : null;
}

/**
 * Normalizes BMKG InfoGempa JSON (autogempa / gempaterkini) into epistemic PhysicalRiskEvent items.
 */
export function parseBmkgInfoGempaPayload(
  rawJson: unknown,
  asOfIso: string = new Date().toISOString()
): PhysicalRiskEvent[] {
  if (!rawJson || typeof rawJson !== "object") return [];
  const root = rawJson as Record<string, unknown>;
  const info = root.Infogempa as Record<string, unknown> | undefined;
  const rawGempa = info?.gempa;
  const list: unknown[] = Array.isArray(rawGempa)
    ? rawGempa
    : rawGempa && typeof rawGempa === "object"
    ? [rawGempa]
    : [];

  const events: PhysicalRiskEvent[] = [];
  for (let i = 0; i < list.length; i += 1) {
    const row = list[i];
    if (!row || typeof row !== "object") continue;
    const rec = row as Record<string, unknown>;
    const coords = parseBmkgLatLon(rec);
    if (!coords) continue;

    const mag = parseFloat(String(rec.Magnitude ?? ""));
    if (!Number.isFinite(mag) || mag < 4.5) continue;

    const nearest = findNearestHub(coords.lat, coords.lon, 650);
    if (!nearest && mag < 5.2 && i > 0) continue;

    const wilayah = sanitizePlainText(rec.Wilayah, 96) || "Wilayah Indonesia";
    const kedalaman = sanitizePlainText(rec.Kedalaman, 32);
    const dtRaw = typeof rec.DateTime === "string" ? rec.DateTime.trim() : "";
    const parsedTime = dtRaw ? new Date(dtRaw) : null;
    const observedAtIso =
      parsedTime && !Number.isNaN(parsedTime.getTime()) ? parsedTime.toISOString() : asOfIso;

    const severity: PhysicalRiskSeverity =
      mag >= 6.0 || (nearest && nearest.distanceKm <= 220 && mag >= 5.2)
        ? "critical"
        : mag >= 5.2 || nearest
        ? "elevated"
        : "info";

    events.push({
      id: `bmkg:${observedAtIso}:${coords.lat.toFixed(2)}:${coords.lon.toFixed(2)}`,
      source: "bmkg",
      category: "earthquake",
      severity,
      title: `Gempa M ${mag.toFixed(1)} — ${wilayah}`,
      regionLabel: wilayah,
      lat: coords.lat,
      lon: coords.lon,
      observedAtIso,
      observedWib: formatIsoToWib(observedAtIso),
      metricLabel: `M ${mag.toFixed(1)}${kedalaman ? ` · ${kedalaman}` : ""}`,
      nearestHubId: nearest?.hub.id,
      nearestHubName: nearest?.hub.shortLabel,
      distanceKm: nearest?.distanceKm,
      corridorId: nearest?.hub.corridorId,
      affectedTickers: nearest?.hub.tickers ?? [],
      sourceUrl: "https://data.bmkg.go.id/",
      epistemic: createEpistemicMeta({
        tier: "open_feed_event",
        asOf: observedAtIso,
        sourceLabel: "BMKG InfoGempa",
        methodNote: nearest
          ? `Radius ${nearest.distanceKm} km dari hub ${nearest.hub.shortLabel}.`
          : "Pantauan seismik nasional BMKG (M >= 4,5).",
      }),
    });

    if (events.length >= 8) break;
  }

  return events;
}

const GDACS_TYPE_LABELS: Readonly<Record<string, string>> = {
  TC: "Siklon Tropis",
  FL: "Banjir Besar",
  EQ: "Gempa Regional",
  VO: "Erupsi Vulkanik",
  DR: "Kekeringan",
  WF: "Kebakaran Lahan",
};

/**
 * Normalizes GDACS GeoJSON event list into Indo-Pacific / Indian Ocean / Gulf corridor risk events.
 */
export function parseGdacsGeoJsonPayload(
  rawJson: unknown,
  asOfIso: string = new Date().toISOString()
): PhysicalRiskEvent[] {
  if (!rawJson || typeof rawJson !== "object") return [];
  const root = rawJson as Record<string, unknown>;
  const features = Array.isArray(root.features) ? root.features : [];
  const events: PhysicalRiskEvent[] = [];

  for (const feat of features) {
    if (!feat || typeof feat !== "object") continue;
    const f = feat as Record<string, unknown>;
    const geom = f.geometry as Record<string, unknown> | undefined;
    const props = (f.properties as Record<string, unknown> | undefined) ?? {};
    const coordsArr = Array.isArray(geom?.coordinates) ? geom.coordinates : null;
    if (!coordsArr || coordsArr.length < 2) continue;

    const lon = Number(coordsArr[0]);
    const lat = Number(coordsArr[1]);
    if (!isValidCoordinate(lat, lon)) continue;

    // Fokus Indo-Pasifik, Samudra Hindia, dan Timur Tengah (jalur pelayaran & rantai pasok RI)
    if (lat < -25 || lat > 42 || lon < 32 || lon > 155) continue;

    const alertRaw = String(props.alertlevel ?? "Green").trim().toLowerCase();
    const severity: PhysicalRiskSeverity =
      alertRaw === "red" ? "critical" : alertRaw === "orange" ? "elevated" : "info";
    if (severity === "info" && events.length >= 6) continue;

    const eventType = String(props.eventtype ?? "").trim().toUpperCase();
    const typeLabel = GDACS_TYPE_LABELS[eventType] || "Bencana Regional";
    const name =
      sanitizePlainText(props.name ?? props.eventname ?? props.country, 88) || typeLabel;
    const country = sanitizePlainText(props.country, 48);
    const rawDate =
      typeof props.todate === "string"
        ? props.todate
        : typeof props.fromdate === "string"
        ? props.fromdate
        : "";
    const parsedDate = rawDate ? new Date(rawDate) : null;
    const observedAtIso =
      parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString() : asOfIso;

    const nearest = findNearestHub(lat, lon, 1600);
    const urlObj = props.url as Record<string, unknown> | undefined;
    const sourceUrl = sanitizeExternalHttpUrl(urlObj?.report ?? props.link);

    const eventIdRaw = sanitizePlainText(String(props.eventid ?? `${lat}_${lon}`), 40);

    events.push({
      id: `gdacs:${eventType || "EV"}:${eventIdRaw}`,
      source: "gdacs",
      category: eventType === "EQ" ? "earthquake" : "cyclone_flood",
      severity,
      title: `${typeLabel}: ${name}`,
      regionLabel: country || name,
      lat,
      lon,
      observedAtIso,
      observedWib: formatIsoToWib(observedAtIso),
      metricLabel: `GDACS ${alertRaw.toUpperCase()}`,
      nearestHubId: nearest?.hub.id,
      nearestHubName: nearest?.hub.shortLabel,
      distanceKm: nearest?.distanceKm,
      corridorId: nearest?.hub.corridorId ?? "malacca_strait",
      affectedTickers: nearest?.hub.tickers ?? ["SMDR", "ADRO"],
      sourceUrl,
      epistemic: createEpistemicMeta({
        tier: "open_feed_event",
        asOf: observedAtIso,
        sourceLabel: "GDACS UN/EC",
        methodNote: `Alert level ${alertRaw.toUpperCase()} pada koridor Indo-Pasifik/Teluk.`,
      }),
    });

    if (events.length >= 10) break;
  }

  return events;
}

/**
 * Normalizes Open-Meteo Marine single or multi-point JSON into checkpoint wave readings & risk alerts.
 */
export function parseOpenMeteoMarinePayload(
  rawJson: unknown,
  checkpoints: readonly MarineCheckpointDef[] = MARINE_CHECKPOINTS,
  asOfIso: string = new Date().toISOString()
): {
  readings: MarineCheckpointReading[];
  events: PhysicalRiskEvent[];
} {
  const rawList: unknown[] = Array.isArray(rawJson)
    ? rawJson
    : rawJson && typeof rawJson === "object"
    ? [rawJson]
    : [];

  const readings: MarineCheckpointReading[] = [];
  const events: PhysicalRiskEvent[] = [];

  for (let i = 0; i < checkpoints.length; i += 1) {
    const cp = checkpoints[i];
    const rec = (rawList[i] as Record<string, unknown> | undefined) ?? undefined;
    const current = (rec?.current as Record<string, unknown> | undefined) ?? undefined;
    const rawWave = current?.wave_height;
    const rawWindWave = current?.wind_wave_height;
    const waveHeightMeters =
      typeof rawWave === "number" && Number.isFinite(rawWave) && rawWave >= 0
        ? Number(rawWave.toFixed(2))
        : null;
    const windWaveMeters =
      typeof rawWindWave === "number" && Number.isFinite(rawWindWave) && rawWindWave >= 0
        ? Number(rawWindWave.toFixed(2))
        : null;
    const timeStr = typeof current?.time === "string" ? current.time : asOfIso;
    const parsedTime = new Date(timeStr);
    const observedAtIso = !Number.isNaN(parsedTime.getTime()) ? parsedTime.toISOString() : asOfIso;

    const severity: PhysicalRiskSeverity =
      waveHeightMeters === null
        ? "info"
        : waveHeightMeters >= 2.5
        ? "critical"
        : waveHeightMeters >= 1.5
        ? "elevated"
        : "info";

    const epistemic =
      waveHeightMeters !== null
        ? createEpistemicMeta({
            tier: "open_feed_event",
            asOf: observedAtIso,
            sourceLabel: "Open-Meteo Marine",
            methodNote: `Tinggi gelombang signifikan ${waveHeightMeters.toFixed(2)} m.`,
          })
        : createEpistemicMeta({
            tier: "not_observable",
            asOf: asOfIso,
            sourceLabel: "Open-Meteo Marine",
            unobservableReason: `Telemetri gelombang ${cp.name} sementara tidak tersedia.`,
          });

    readings.push({
      id: cp.id,
      name: cp.name,
      shortLabel: cp.shortLabel,
      lat: cp.lat,
      lon: cp.lon,
      corridorId: cp.corridorId,
      waveHeightMeters,
      windWaveMeters,
      severity,
      observedAtIso,
      observedWib: formatIsoToWib(observedAtIso),
      affectedTickers: cp.affectedTickers,
      epistemic,
    });

    if (waveHeightMeters !== null && severity !== "info") {
      events.push({
        id: `marine:${cp.id}:${observedAtIso.slice(0, 13)}`,
        source: "open_meteo_marine",
        category: "marine_wave",
        severity,
        title: `Gelombang ${waveHeightMeters.toFixed(1)} m di ${cp.name}`,
        regionLabel: cp.name,
        lat: cp.lat,
        lon: cp.lon,
        observedAtIso,
        observedWib: formatIsoToWib(observedAtIso),
        metricLabel: `Gelombang ${waveHeightMeters.toFixed(1)} m`,
        corridorId: cp.corridorId,
        affectedTickers: cp.affectedTickers,
        sourceUrl: "https://open-meteo.com/en/docs/marine-weather-api",
        epistemic,
      });
    }
  }

  return { readings, events };
}

/**
 * Parses NASA FIRMS VIIRS CSV payload (when NASA_FIRMS_MAP_KEY is configured server-side)
 * and aggregates Sumatra (CPO) & Kalimantan (Coal/HTI) thermal hotspot clusters.
 */
export function parseNasaFirmsCsvPayload(
  csvText: string,
  asOfIso: string = new Date().toISOString()
): PhysicalRiskEvent[] {
  if (!csvText || typeof csvText !== "string") return [];
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const headers = lines[0].split(",").map((h) => h.trim().toLowerCase());
  const latIdx = headers.indexOf("latitude");
  const lonIdx = headers.indexOf("longitude");
  const dateIdx = headers.indexOf("acq_date");
  if (latIdx < 0 || lonIdx < 0) return [];

  const buckets: {
    id: string;
    title: string;
    regionLabel: string;
    hubId: string;
    corridorId: string;
    latMin: number;
    latMax: number;
    lonMin: number;
    lonMax: number;
    anchorLat: number;
    anchorLon: number;
    tickers: string[];
    count: number;
    latestDate: string;
  }[] = [
    {
      id: "firms:sumatra_cpo",
      title: "Klaster Hotspot Termal Sumatra",
      regionLabel: "Riau–Jambi–Sumsel",
      hubId: "riau_jambi_cpo",
      corridorId: "malacca_strait",
      latMin: -5.5,
      latMax: 5.8,
      lonMin: 95.0,
      lonMax: 106.2,
      anchorLat: 0.51,
      anchorLon: 101.45,
      tickers: ["AALI", "LSIP", "TAPG", "DSNG"],
      count: 0,
      latestDate: "",
    },
    {
      id: "firms:kalimantan_basin",
      title: "Klaster Hotspot Termal Kalimantan",
      regionLabel: "Kaltim–Kalsel–Kalteng",
      hubId: "kutai_mahakam_coal",
      corridorId: "makassar_mahakam_coal",
      latMin: -4.5,
      latMax: 4.5,
      lonMin: 108.0,
      lonMax: 119.0,
      anchorLat: -0.5,
      anchorLon: 117.15,
      tickers: ["ADRO", "ITMG", "INKP"],
      count: 0,
      latestDate: "",
    },
  ];

  for (let i = 1; i < lines.length; i += 1) {
    const cols = lines[i].split(",");
    const lat = Number(cols[latIdx]);
    const lon = Number(cols[lonIdx]);
    if (!isValidCoordinate(lat, lon)) continue;

    const acqDate = dateIdx >= 0 ? sanitizePlainText(cols[dateIdx], 20) : "";
    for (const bucket of buckets) {
      if (
        lat >= bucket.latMin &&
        lat <= bucket.latMax &&
        lon >= bucket.lonMin &&
        lon <= bucket.lonMax
      ) {
        bucket.count += 1;
        if (acqDate && acqDate > bucket.latestDate) {
          bucket.latestDate = acqDate;
        }
        break;
      }
    }
  }

  return buckets
    .filter((b) => b.count > 0)
    .map((b) => {
      const severity: PhysicalRiskSeverity =
        b.count >= 25 ? "critical" : b.count >= 6 ? "elevated" : "info";
      return {
        id: b.id,
        source: "nasa_firms" as const,
        category: "thermal_hotspot" as const,
        severity,
        title: `${b.title} (${b.count} titik VIIRS)`,
        regionLabel: b.regionLabel,
        lat: b.anchorLat,
        lon: b.anchorLon,
        observedAtIso: asOfIso,
        observedWib: formatIsoToWib(asOfIso),
        metricLabel: `${b.count} hotspot VIIRS`,
        nearestHubId: b.hubId,
        nearestHubName: b.regionLabel,
        corridorId: b.corridorId,
        affectedTickers: b.tickers,
        sourceUrl: "https://firms.modaps.eosdis.nasa.gov/",
        epistemic: createEpistemicMeta({
          tier: "open_feed_event",
          asOf: asOfIso,
          sourceLabel: "NASA FIRMS VIIRS",
          methodNote: `Agregasi 24 jam (${b.count} titik panas terdeteksi di ${b.regionLabel}).`,
        }),
      };
    });
}

export function createFirmsNotObservableMeta(asOfIso: string = new Date().toISOString()): EpistemicMeta {
  return createEpistemicMeta({
    tier: "not_observable",
    asOf: asOfIso,
    sourceLabel: "NASA FIRMS VIIRS",
    unobservableReason:
      "NASA_FIRMS_MAP_KEY belum dikonfigurasi di server — overlay hotspot termal VIIRS dinonaktifkan secara jujur.",
  });
}

export function computeCorridorAlertMap(
  events: readonly PhysicalRiskEvent[]
): Record<string, CorridorAlertStatus> {
  const map: Record<string, CorridorAlertStatus> = {};
  for (const c of STRATEGIC_CORRIDORS) {
    map[c.id] = "normal";
  }
  for (const ev of events) {
    if (!ev.corridorId) continue;
    const prev = map[ev.corridorId] ?? "normal";
    if (ev.severity === "critical") {
      map[ev.corridorId] = "disrupted";
    } else if (ev.severity === "elevated" && prev !== "disrupted") {
      map[ev.corridorId] = "elevated";
    }
  }
  return map;
}

export function buildFallbackPhysicalSnapshot(
  asOfIso: string = new Date().toISOString()
): PhysicalFeedsSnapshot {
  const marineReadings: MarineCheckpointReading[] = MARINE_CHECKPOINTS.map((cp) => ({
    id: cp.id,
    name: cp.name,
    shortLabel: cp.shortLabel,
    lat: cp.lat,
    lon: cp.lon,
    corridorId: cp.corridorId,
    waveHeightMeters: null,
    windWaveMeters: null,
    severity: "info",
    observedAtIso: asOfIso,
    observedWib: formatIsoToWib(asOfIso),
    affectedTickers: cp.affectedTickers,
    epistemic: createEpistemicMeta({
      tier: "not_observable",
      asOf: asOfIso,
      sourceLabel: "Open-Meteo Marine",
      unobservableReason: "Menunggu respons telemetri laut Open-Meteo.",
    }),
  }));

  return {
    corridors: STRATEGIC_CORRIDORS,
    hubs: PHYSICAL_ASSET_HUBS,
    events: [],
    marineCheckpoints: marineReadings,
    sourceStatuses: {
      bmkg: createEpistemicMeta({
        tier: "not_observable",
        asOf: asOfIso,
        sourceLabel: "BMKG InfoGempa",
        unobservableReason: "Feed BMKG belum terhubung atau timeout sementara.",
      }),
      gdacs: createEpistemicMeta({
        tier: "not_observable",
        asOf: asOfIso,
        sourceLabel: "GDACS UN/EC",
        unobservableReason: "Feed GDACS belum terhubung atau timeout sementara.",
      }),
      marine: createEpistemicMeta({
        tier: "not_observable",
        asOf: asOfIso,
        sourceLabel: "Open-Meteo Marine",
        unobservableReason: "Feed gelombang Open-Meteo Marine belum terhubung.",
      }),
      firms: createFirmsNotObservableMeta(asOfIso),
    },
    activeCorridorAlerts: computeCorridorAlertMap([]),
    timestamp: asOfIso,
    isFallback: true,
  };
}

function matchMacroDriverTicker(
  macroTickers: readonly MarketTickerItem[],
  driverKey: string
): MarketTickerItem | undefined {
  const aliasMap: Record<string, string[]> = {
    USD_IDR: ["USD/IDR", "USDIDR", "IDR=X"],
    US_10Y: ["US 10Y", "US10Y", "^TNX"],
    DXY: ["DXY", "DX-Y.NYB"],
    BRENT: ["BRENT", "BZ=F"],
    COAL: ["COAL", "MTF=F"],
    GOLD: ["GOLD", "GC=F"],
    SP500: ["S&P 500", "SP500", "^GSPC"],
  };
  const aliases = aliasMap[driverKey] ?? [driverKey];
  return macroTickers.find((m) => {
    const sym = m.symbol.toUpperCase();
    const nm = m.name.toUpperCase();
    return aliases.some((a) => sym.includes(a.toUpperCase()) || nm.includes(a.toUpperCase()));
  });
}

/**
 * Evaluates all 6 Theme-to-Ticker 2-Link Causal Chains using live macro tickers + physical corridor alerts.
 */
export function evaluateThemeCausalMatrix(
  macroTickers: readonly MarketTickerItem[],
  physicalSnapshot?: PhysicalFeedsSnapshot | null
): EvaluatedThemeCausalRow[] {
  const events = physicalSnapshot?.events ?? [];
  const marineReadings = physicalSnapshot?.marineCheckpoints ?? [];
  const asOfIso = physicalSnapshot?.timestamp ?? new Date().toISOString();

  return THEME_CAUSAL_CHAINS.map((chain) => {
    const themeCorridorIds = new Set(
      STRATEGIC_CORRIDORS.filter((c) => c.themeId === chain.id).map((c) => c.id)
    );
    const themeHubIds = new Set(
      PHYSICAL_ASSET_HUBS.filter((h) => h.themeId === chain.id).map((h) => h.id)
    );

    const matchedMacro = chain.macroDrivers
      .map((drv) => ({ drv, item: matchMacroDriverTicker(macroTickers, drv) }))
      .filter((entry): entry is { drv: string; item: MarketTickerItem } => Boolean(entry.item));

    const matchedEvents = events.filter(
      (ev) =>
        (ev.nearestHubId && themeHubIds.has(ev.nearestHubId)) ||
        (ev.corridorId && themeCorridorIds.has(ev.corridorId))
    );
    const matchedMarine = marineReadings.filter(
      (m) => themeCorridorIds.has(m.corridorId) && m.waveHeightMeters !== null
    );

    const hasElevatedPhysical = matchedEvents.some(
      (e) => e.severity === "elevated" || e.severity === "critical"
    );
    const hasSignificantMacro = matchedMacro.some((m) => Math.abs(m.item.change) >= 0.8);

    const statusLabel: EvaluatedThemeCausalRow["statusLabel"] = hasElevatedPhysical
      ? "Waspada Fisik"
      : hasSignificantMacro
      ? "Katalis Aktif"
      : "Baseline Struktural";

    const tone: EvaluatedThemeCausalRow["tone"] = hasElevatedPhysical
      ? "amber"
      : hasSignificantMacro
      ? "emerald"
      : "teal";

    const liveMacroSignalText =
      matchedMacro.length > 0
        ? matchedMacro
            .map(
              (m) =>
                `${m.item.symbol} ${m.item.change >= 0 ? "+" : ""}${m.item.change.toFixed(1)}%`
            )
            .join(" · ")
        : "Menunggu sinyal makro";

    let livePhysicalSignalText = "Kondisi koridor normal";
    if (matchedEvents.length > 0) {
      livePhysicalSignalText = matchedEvents[0].title;
    } else if (matchedMarine.length > 0 && matchedMarine[0].waveHeightMeters !== null) {
      livePhysicalSignalText = `Gelombang ${matchedMarine[0].shortLabel} ${matchedMarine[0].waveHeightMeters.toFixed(1)} m`;
    } else if (chain.id === "cpo_sumatra_thermal" && physicalSnapshot?.sourceStatuses.firms.tier === "not_observable") {
      livePhysicalSignalText = "Hotspot FIRMS belum aktif (tanpa key)";
    }

    const primaryEventMeta = matchedEvents[0]?.epistemic ?? matchedMarine[0]?.epistemic;
    const hasLiveMacro = matchedMacro.some((m) => !m.item.isFallback);

    const epistemic: EpistemicMeta = primaryEventMeta && primaryEventMeta.tier === "open_feed_event"
      ? primaryEventMeta
      : hasLiveMacro
      ? createEpistemicMeta({
          tier: "verified_live",
          asOf: asOfIso,
          sourceLabel: "Yahoo Macro + Registri Koridor",
          methodNote: "Kombinasi indikator makro live dan rantai kausal deterministik BEI.",
        })
      : createEpistemicMeta({
          tier: "model_estimate",
          asOf: asOfIso,
          sourceLabel: "Registri Koridor StocksSense",
          methodNote: "Pemetaan struktural 2-link fisik-ke-emiten BEI (baseline non-live).",
        });

    const secondaryEpistemic =
      chain.id === "cpo_sumatra_thermal" &&
      physicalSnapshot?.sourceStatuses.firms.tier === "not_observable"
        ? physicalSnapshot.sourceStatuses.firms
        : undefined;

    return {
      ...chain,
      statusLabel,
      tone,
      liveMacroSignalText,
      livePhysicalSignalText,
      matchedEventsCount: matchedEvents.length,
      epistemic,
      ...(secondaryEpistemic ? { secondaryEpistemic } : {}),
    };
  });
}
