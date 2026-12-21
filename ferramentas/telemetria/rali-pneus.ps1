# rali-pneus.ps1: analise dos pneus roda a roda, pelas forcas que o ACR entrega em cada roda
# (canais mz, fx e fy do layout de memoria do ACC, mais carga, deriva e escorregamento por roda).
# Le as mesmas gravacoes do rali-gravar.ps1. Complementa o rali-analisar.ps1, que mede pelo carro inteiro.
# Uso: pwsh -NoProfile -File rali-pneus.ps1 [-Pasta <pasta>] [-Arquivos a.bin.gz,b.bin.gz] [-Saida relatorio.txt]
param(
[string]$Pasta = '',
[string[]]$Arquivos,
[string]$Saida
)
$ErrorActionPreference = 'Stop'
Add-Type -Language CSharp -IgnoreWarnings -TypeDefinition @'
using System; using System.Collections.Generic; using System.IO; using System.IO.Compression;
using System.Linq; using System.Text; using System.Globalization;
namespace RaliPneus {
public static class A {
const double GR = 9.81, FZ0 = 3000;
static readonly string[] RD = { "FL", "FR", "RL", "RR" };
// canais guardados (slot = offset/4 do SPageFilePhysics do ACC)
static readonly int[] SL = Slots();
static readonly int[] MAP = Mapa();
static int[] Slots() {
var l = new List<int> { 0, 1, 2, 4, 5, 6, 7, 11, 12, 13, 72, 73, 74, 75, 76, 77, 142, 143, 144 };
for (int i = 0; i < 4; i++) l.AddRange(new[] { 14 + i, 18 + i, 22 + i, 26 + i, 38 + i, 46 + i, 148 + i, 152 + i, 156 + i, 160 + i, 164 + i, 174 + i });
for (int j = 105; j <= 140; j++) l.Add(j);
return l.Distinct().OrderBy(x => x).ToArray(); }
static int[] Mapa() { var m = Enumerable.Repeat(-1, 200).ToArray(); for (int c = 0; c < SL.Length; c++) m[SL[c]] = c; return m; }
static double DT = 0.003; static float[] D; static int NC; static double[] Tm; static int[] Kp; static int N; static int Pas = 1; static long ContaF; static long Ini0;
static int[] seg, TrechoDe; static bool[] Firme; static bool[][] FirmeR; static List<string> NomesT; static StringBuilder sb; static List<string> Resumo;
static readonly CultureInfo C = CultureInfo.InvariantCulture;
// colunas usadas na analise (forcas ja com o sinal do escorregamento)
static double[] V, GAS, BRK, STEER, GEAR, FFB; static double[][] FZ, OM, TA, KK, FXw, FYw, MZw; static double Massa;
static void L(string s) { sb.AppendLine(s); }
static string F(double v, int d = 2) { return double.IsNaN(v) || double.IsInfinity(v) ? "-" : v.ToString("F" + d, C); }
static double Fv(int k, int s) { return D[(long)Kp[k] * NC + MAP[s]]; }
static double[] Col(int s) { var r = new double[N]; for (int k = 0; k < N; k++) r[k] = Fv(k, s); return r; }
static double[] ColI(int s) { var r = new double[N]; for (int k = 0; k < N; k++) r[k] = BitConverter.SingleToInt32Bits(D[(long)Kp[k] * NC + MAP[s]]); return r; }
class Est { public double t; public string carro, pista; }
// ---------- leitura das gravacoes RALITEL1 ----------
static Stream Abrir(string a) { return new GZipStream(new BufferedStream(new FileStream(a, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete), 1 << 20), CompressionMode.Decompress); }
static bool LerTudo(Stream s, byte[] b, int n) { int o = 0; while (o < n) { int r = s.Read(b, o, n - o); if (r <= 0) return false; o += r; } return true; }
static void Cab(Stream s, out long freq, out long ini, out int P, out int G, out int S) {
var h = new byte[36]; if (!LerTudo(s, h, 36) || Encoding.ASCII.GetString(h, 0, 8) != "RALITEL1") throw new Exception("cabecalho invalido");
freq = BitConverter.ToInt64(h, 8); ini = BitConverter.ToInt64(h, 16); P = BitConverter.ToInt32(h, 24); G = BitConverter.ToInt32(h, 28); S = BitConverter.ToInt32(h, 32); }
static string WStr(byte[] b, int off, int max) { var c = new StringBuilder(); for (int i = 0; i < max && off + 2 * i + 1 < b.Length; i++) { char ch = (char)BitConverter.ToUInt16(b, off + 2 * i); if (ch == 0) break; c.Append(ch); } return c.ToString(); }
// enche = false: so conta os registros de fisica
static void Passar(string a, bool enche, ref long n, ref long pos, double[] tAll, int[] pid, List<double> gT, List<int> gS, List<Est> est) {
using (var s = Abrir(a)) { long freq, ini; int P, G, S; Cab(s, out freq, out ini, out P, out G, out S);
var h = new byte[9]; var b = new byte[Math.Max(P, Math.Max(G, S))]; long tsF = long.MinValue; if (enche && Ini0 == long.MinValue) Ini0 = ini;
try { while (LerTudo(s, h, 9)) { int len = h[0] == 1 ? P : h[0] == 2 ? G : h[0] == 3 ? S : -1; if (len < 0 || !LerTudo(s, b, len)) break;
if (!enche) { if (h[0] == 1) n++; continue; }
long ts = BitConverter.ToInt64(h, 1); if (tsF == long.MinValue) tsF = ts; double t = (ini - Ini0) / 1e7 + (ts - tsF) / (double)freq;
if (h[0] == 1) { if (ContaF++ % Pas == 0 && pos < tAll.Length) { long o = pos * NC; for (int c = 0; c < NC; c++) D[o + c] = 4 * SL[c] + 4 <= P ? BitConverter.ToSingle(b, 4 * SL[c]) : 0f; tAll[pos] = t; pid[pos] = BitConverter.ToInt32(b, 0); pos++; } }
else if (h[0] == 2) { gT.Add(t); gS.Add(BitConverter.ToInt32(b, 4)); }
else if (h[0] == 3 && S >= 200) { var e = new Est { t = t, carro = WStr(b, 68, 33), pista = WStr(b, 134, 33) }; if (est.Count == 0 || est[est.Count - 1].pista != e.pista || est[est.Count - 1].carro != e.carro) est.Add(e); } } }
catch (InvalidDataException) { } catch (IOException) { } }
}
public static string Rodar(string[] arqs) {
sb = new StringBuilder(); Resumo = new List<string>(); Ini0 = long.MinValue; NC = SL.Length; ContaF = 0; FXw = null; FYw = null; MZw = null;
L("RELATORIO DOS PNEUS RODA A RODA (rali-pneus.ps1)  " + DateTime.Now.ToString("yyyy-MM-dd HH:mm", C));
long total = 0, pos0 = 0; foreach (var a in arqs) Passar(a, false, ref total, ref pos0, null, null, null, null, null);
if (total == 0) { L("Nenhum registro de fisica nas gravacoes."); return sb.ToString(); }
Pas = (int)Math.Max(1, Math.Ceiling(total / 400000.0)); long cap = (total + Pas - 1) / Pas;
D = new float[cap * NC]; var tAll = new double[cap]; var pid = new int[cap]; var gT = new List<double>(); var gS = new List<int>(); var est = new List<Est>();
long pos = 0, nada = 0; foreach (var a in arqs) Passar(a, true, ref nada, ref pos, tAll, pid, gT, gS, est);
L("Arquivos: " + string.Join(", ", arqs.Select(Path.GetFileName)) + (Pas > 1 ? "  (sessao longa: 1 de cada " + Pas + " registros)" : ""));
var kept = new List<int>(); int gi = -1, lastPid = int.MinValue; bool temG = gT.Count > 0;
for (int i = 0; i < pos; i++) { while (gi + 1 < gT.Count && gT[gi + 1] <= tAll[i]) gi++; int st = temG ? (gi >= 0 ? gS[gi] : -1) : 2; if (st != 2 || pid[i] == lastPid) continue; lastPid = pid[i]; kept.Add(i); }
if (kept.Count < 1000) kept = Enumerable.Range(0, (int)pos).ToList();
Kp = kept.ToArray(); N = Kp.Length; Tm = new double[N]; for (int k = 0; k < N; k++) Tm[k] = tAll[Kp[k]];
seg = new int[N]; int sid = 0; double vivo = 0; var ldt = new List<double>(); for (int k = 1; k < N; k++) { double dt = Tm[k] - Tm[k - 1]; if (dt > 0.1 || dt <= 0) sid++; else { vivo += dt; if (k % 7 == 0) ldt.Add(dt); } seg[k] = sid; }
DT = ldt.Count > 10 ? Med(ldt) : 0.003;
L("Registros de fisica: " + total + "  ao vivo: " + N + "  tempo ao vivo: " + F(vivo, 1) + " s  (" + F(N / Math.Max(vivo, 1e-9), 0) + " por segundo)");
foreach (var e in est) L("Estatico t=" + F(e.t, 1) + "s carro='" + e.carro + "' pista='" + e.pista + "'");
Trechos(est);
try { Analisar(); } catch (Exception ex) { L("ERRO na analise: " + ex.GetType().Name + ": " + ex.Message + " @ " + (ex.StackTrace ?? "").Split('\n').FirstOrDefault()); }
return sb.ToString(); }
static void Trechos(List<Est> est) {
NomesT = new List<string>(); TrechoDe = new int[N];
if (est.Count == 0) { NomesT.Add("tudo"); return; }
var idx = new int[est.Count];
for (int i = 0; i < est.Count; i++) { string nm = string.IsNullOrWhiteSpace(est[i].pista) ? "especial?" : est[i].pista; int j = NomesT.IndexOf(nm); if (j < 0) { NomesT.Add(nm); j = NomesT.Count - 1; } idx[i] = j; }
var ord = Enumerable.Range(0, est.Count).OrderBy(i => est[i].t).ToArray(); int e = 0;
for (int k = 0; k < N; k++) { while (e + 1 < ord.Length && est[ord[e + 1]].t <= Tm[k]) e++; TrechoDe[k] = idx[ord[e]]; } }
// ---------- estatistica ----------
static double Med(List<double> x) { if (x.Count == 0) return double.NaN; var a = x.ToArray(); Array.Sort(a); int n = a.Length; return n % 2 == 1 ? a[n / 2] : 0.5 * (a[n / 2 - 1] + a[n / 2]); }
static double Pct(List<double> x, double p) { if (x.Count == 0) return double.NaN; var a = x.ToArray(); Array.Sort(a); double r = p / 100 * (a.Length - 1); int i = (int)Math.Floor(r); int j = Math.Min(a.Length - 1, i + 1); return a[i] + (a[j] - a[i]) * (r - i); }
static double Corr(double[] x, double[] y, Func<int, bool> ok) { double sx = 0, sy = 0, sxx = 0, syy = 0, sxy = 0; long n = 0;
for (int k = 0; k < N; k++) { if (!ok(k)) continue; double a = x[k], b = y[k]; if (double.IsNaN(a) || double.IsNaN(b)) continue; n++; sx += a; sy += b; sxx += a * a; syy += b * b; sxy += a * b; }
if (n < 10) return double.NaN; double vx = sxx - sx * sx / n, vy = syy - sy * sy / n; if (vx <= 1e-12 || vy <= 1e-12) return double.NaN; return (sxy - sx * sy / n) / Math.Sqrt(vx * vy); }
static void Reta(List<double> x, List<double> y, out double a, out double b) { int n = x.Count; double sx = 0, sy = 0, sxx = 0, sxy = 0; for (int i = 0; i < n; i++) { sx += x[i]; sy += y[i]; sxx += x[i] * x[i]; sxy += x[i] * y[i]; }
double d = n * sxx - sx * sx; a = d != 0 ? (n * sxy - sx * sy) / d : double.NaN; b = n > 0 ? (sy - a * sx) / n : double.NaN; }
static double Std(double[] x) { double s = 0, ss = 0; for (int k = 0; k < N; k++) { s += x[k]; ss += x[k] * x[k]; } double m = s / N; return Math.Sqrt(Math.Max(0, ss / N - m * m)); }
static double[] Deriv(double[] x, double h) { var r = new double[N]; int a = 0, b = 0;
for (int k = 0; k < N; k++) { if (a > k) a = k; while (a < k && (Tm[k] - Tm[a] > h || seg[a] != seg[k])) a++; if (b < k) b = k; while (b + 1 < N && seg[b + 1] == seg[k] && Tm[b + 1] - Tm[k] <= h) b++;
r[k] = b > a ? (x[b] - x[a]) / (Tm[b] - Tm[a]) : 0; } return r; }
static double[] Media(double[] x, double h) { var r = new double[N]; int a = 0, b = 0; double s = 0;
for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1]) { a = k; b = k; s = x[k]; }
while (b + 1 < N && seg[b + 1] == seg[k] && Tm[b + 1] - Tm[k] <= h) { b++; s += x[b]; }
while (Tm[k] - Tm[a] > h) { s -= x[a]; a++; }
r[k] = s / (b - a + 1); } return r; }
static double Suave(double e0, double e1, double x) { double t = Math.Max(0, Math.Min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
static double Cq(double queda) { return 2 - (2 / Math.PI) * Math.Asin(Math.Max(0.05, Math.Min(0.999, queda))); }
static double Fc(double fz, double k) { return Math.Max(0.55, Math.Min(1.3, 1 - k * (fz - FZ0) / FZ0)); }
static string Tab(string titulo, double[] bordas, List<double> xs, List<double> ys, int minN, int dx, int dy) {
var t = new StringBuilder(titulo + "\n"); int nb = bordas.Length - 1; var gr = new List<double>[nb]; for (int i = 0; i < nb; i++) gr[i] = new List<double>();
for (int i = 0; i < xs.Count; i++) { int j = Array.BinarySearch(bordas, xs[i]); if (j < 0) j = ~j - 1; if (j >= 0 && j < nb) gr[j].Add(ys[i]); }
for (int i = 0; i < nb; i++) if (gr[i].Count >= minN) t.Append("    " + F(bordas[i], dx) + ".." + F(bordas[i + 1], dx) + ": " + F(Med(gr[i]), dy) + "  (p25 " + F(Pct(gr[i], 25), dy) + ", p75 " + F(Pct(gr[i], 75), dy) + ", n " + gr[i].Count + ")\n");
return t.ToString().TrimEnd('\n'); }
// tabela de duas entradas: linhas = faixas de x, colunas = faixas de carga; celula = mediana de y (n)
static void Tab2(string titulo, double[] bx, string[] nomesCol, List<double> xs, List<int> cols, List<double> ys, int minN, int dx, int dy) {
int nb = bx.Length - 1, nc = nomesCol.Length; var g = new List<double>[nb, nc];
for (int i = 0; i < nb; i++) for (int j = 0; j < nc; j++) g[i, j] = new List<double>();
for (int i = 0; i < xs.Count; i++) { int b = Array.BinarySearch(bx, xs[i]); if (b < 0) b = ~b - 1; if (b < 0 || b >= nb || cols[i] < 0 || cols[i] >= nc) continue; g[b, cols[i]].Add(ys[i]); }
L(titulo); L("    " + "faixa".PadRight(14) + string.Join("", nomesCol.Select(s => s.PadLeft(17))));
for (int i = 0; i < nb; i++) { var t = new StringBuilder("    " + (F(bx[i], dx) + ".." + F(bx[i + 1], dx)).PadRight(14)); bool alguma = false;
for (int j = 0; j < nc; j++) { if (g[i, j].Count >= minN) { t.Append((F(Med(g[i, j]), dy) + " (" + g[i, j].Count + ")").PadLeft(17)); alguma = true; } else t.Append("-".PadLeft(17)); }
if (alguma) L(t.ToString()); } }
// ---------- amostras por roda e ajuste do modelo de pneu do simulador ----------
// x = |escorregamento| (tan da deriva ou escorregamento longitudinal), sg = sinal dele, y = forca/carga no sentido do escorregamento,
// o = escorregamento na outra direcao (para o escorregamento combinado), w = roda, k = indice da amostra
class Am { public List<double> x = new List<double>(), fz = new List<double>(), y = new List<double>(), o = new List<double>(), v = new List<double>(); public List<int> w = new List<int>(), k = new List<int>(), sg = new List<int>();
public int Count { get { return y.Count; } }
public void Add(double s, double f, double forca, double outro, double vv, int ww, int kk) { int si = Math.Sign(s); x.Add(Math.Abs(s)); sg.Add(si); fz.Add(f); y.Add(si * forca / f); o.Add(outro); v.Add(vv); w.Add(ww); k.Add(kk); } }
// modelo (o mesmo do js/fisica/pneu.js): u = x/pico, r = |(u, outro/pOutro)|, y = mu*fc(Fz)*sen(C*atan(B*r))*u/r [+ arado*Suave(1,2,u) no lateral]
// fixo = { pico, queda, sensibilidade, arado } (NaN = livre); retorna { mu, pico, queda, sensibilidade, arado, sse, syy, n }
static double[] Aj(Am a, bool lat, double pOutro, double[] fixo, Func<int, bool> sel, out double r2, double eP = 0, double eO = 0, double[] ft = null, double[] ini = null) {
var ids = new List<int>(); for (int j = 0; j < a.Count; j++) if (sel == null || sel(j)) ids.Add(j);
int n = ids.Count; r2 = double.NaN;
if (n < 50) return new[] { double.NaN, double.NaN, double.NaN, double.NaN, double.NaN, double.NaN, double.NaN, n };
Func<int, double> fx = q => fixo == null ? double.NaN : fixo[q];
bool arLivre = double.IsNaN(fx(3)); double arFix = arLivre ? 0 : fx(3);
// o pico vai com (carga / nominal) ^ expoente (eP na direcao ajustada, eO na outra); ft = fator de aderencia pela temperatura de cada amostra
var zP = new double[n]; var zO = new double[n]; var fT = new double[n];
for (int ii = 0; ii < n; ii++) { int j = ids[ii]; double z = Math.Max(0.2, Math.Min(3, a.fz[j] / FZ0)); zP[ii] = eP != 0 ? Math.Pow(z, eP) : 1; zO[ii] = eO != 0 ? Math.Pow(z, eO) : 1; fT[ii] = ft != null ? ft[j] : 1; }
Func<double, double, double, int, double[]> aval = (pk, qd, kc, st) => {
double Cc = Cq(qd), Bc = Math.Tan(Math.PI / (2 * Cc)), np = lat ? Math.Tan(pk * Math.PI / 180) : pk;
double s11 = 0, s12 = 0, s22 = 0, s1y = 0, s2y = 0, syy = 0;
for (int ii = 0; ii < n; ii += st) { int j = ids[ii]; double u = a.x[j] / (np * zP[ii]), o = pOutro > 0 ? a.o[j] / (pOutro * zO[ii]) : 0, r = Math.Sqrt(u * u + o * o);
// arado: entre 1x e 2x o pico, na direcao do escorregamento (de lado e na freada/arrancada), sem depender da temperatura
double f1 = r > 1e-9 ? fT[ii] * Fc(a.fz[j], kc) * Math.Sin(Cc * Math.Atan(Bc * r)) * u / r : 0, f2 = r > 1e-9 ? Suave(1, 2, r) * u / r : 0, yy = a.y[j] - arFix * f2;
s11 += f1 * f1; s12 += f1 * f2; s22 += f2 * f2; s1y += f1 * yy; s2y += f2 * yy; syy += yy * yy; }
double mu, ar = arFix;
if (arLivre) { double det = s11 * s22 - s12 * s12; if (s22 > 1e-9 && Math.Abs(det) > 1e-9 * s11 * s22) { mu = (s1y * s22 - s2y * s12) / det; ar = (s11 * s2y - s12 * s1y) / det; } else { mu = s1y / Math.Max(s11, 1e-12); ar = 0; }
if (ar < 0) { ar = 0; mu = s1y / Math.Max(s11, 1e-12); } if (ar > 0.5) { ar = 0.5; mu = (s1y - 0.5 * s12) / Math.Max(s11, 1e-12); } }
else mu = s1y / Math.Max(s11, 1e-12);
double ae = arLivre ? ar : 0; double sse = syy - 2 * mu * s1y - 2 * ae * s2y + mu * mu * s11 + 2 * mu * ae * s12 + ae * ae * s22;
return new[] { mu, pk, qd, kc, ar, sse, syy, n }; };
Func<int, double, double, double, double[]> grade = (q, lo, hi, d) => { if (!double.IsNaN(fx(q))) return new[] { fx(q) }; var l = new List<double>(); for (double x = lo; x <= hi + 1e-9; x += d) l.Add(x); return l.ToArray(); };
double p0 = lat ? 2 : 0.02, p1 = lat ? 35 : 0.5, dp = lat ? 1 : 0.01, dp2 = lat ? 0.1 : 0.001;
double[] best = null; double bs = double.MaxValue; int st1 = Math.Max(1, n / 5000), st2 = Math.Max(1, n / 25000);
// ini = ajuste anterior: comeca a grade grossa perto dele (os reajustes ficam bem mais rapidos)
if (ini != null && !double.IsNaN(ini[1])) { foreach (var pk in grade(0, Math.Max(p0 / 2, ini[1] - 3 * dp), ini[1] + 3 * dp, dp)) foreach (var qd in grade(1, Math.Max(0.4, ini[2] - 0.1), Math.Min(1.0, ini[2] + 0.1), 0.05)) foreach (var kc in grade(2, Math.Max(0, ini[3] - 0.1), ini[3] + 0.1, 0.05)) { var r = aval(pk, qd, kc, st1); if (r[5] < bs) { bs = r[5]; best = r; } } }
else foreach (var pk in grade(0, p0, p1, dp)) foreach (var qd in grade(1, 0.4, 1.0, 0.05)) foreach (var kc in grade(2, 0, 0.5, 0.05)) { var r = aval(pk, qd, kc, st1); if (r[5] < bs) { bs = r[5]; best = r; } }
// refino: simplex de Nelder-Mead nos livres de (pico, queda, sensibilidade), a partir do melhor da grade. Os tres andam
// juntos num vale estreito (abaixo do pico so aparece a rigidez), e uma busca eixo a eixo ou uma grade fina param antes do fundo
var idx = new List<int>(); for (int q = 0; q < 3; q++) if (double.IsNaN(fx(q))) idx.Add(q);
double[] b0 = { best[1], best[2], best[3] }, lo = { p0 / 2, 0.3, 0 }, hi = { p1 * 1.5, 0.999, 0.6 }, d0 = { dp, 0.05, 0.05 }, tolx = { dp2 / 20, 0.0005, 0.0005 };
int m = idx.Count;
Func<double[], double[]> ev = v => { var c = (double[])b0.Clone(); for (int t = 0; t < m; t++) c[idx[t]] = v[t]; for (int q = 0; q < 3; q++) if (c[q] < lo[q] || c[q] > hi[q]) return null; return aval(c[0], c[1], c[2], st2); };
Func<double[], double> val = r => r == null ? double.MaxValue : r[5];
if (m == 0) best = aval(b0[0], b0[1], b0[2], st2);
else { var P = new double[m + 1][]; var R = new double[m + 1][];
for (int sx = 0; sx <= m; sx++) { P[sx] = new double[m]; for (int t = 0; t < m; t++) P[sx][t] = b0[idx[t]] + (sx == t + 1 ? d0[idx[t]] : 0); R[sx] = ev(P[sx]);
if (R[sx] == null && sx > 0) { P[sx][sx - 1] = b0[idx[sx - 1]] - d0[idx[sx - 1]]; R[sx] = ev(P[sx]); } }
for (int it = 0; it < 500; it++) { var ord = Enumerable.Range(0, m + 1).OrderBy(q => val(R[q])).ToArray(); P = ord.Select(q => P[q]).ToArray(); R = ord.Select(q => R[q]).ToArray();
bool pequeno = true; for (int t = 0; t < m; t++) { double mn = double.MaxValue, mx = double.MinValue; for (int q = 0; q <= m; q++) { mn = Math.Min(mn, P[q][t]); mx = Math.Max(mx, P[q][t]); } if (mx - mn > tolx[idx[t]]) pequeno = false; }
if (pequeno) break;
var cg = new double[m]; for (int q = 0; q < m; q++) for (int t = 0; t < m; t++) cg[t] += P[q][t] / m;
Func<double, double[]> pt = a => { var v = new double[m]; for (int t = 0; t < m; t++) v[t] = cg[t] + a * (P[m][t] - cg[t]); return v; };
var xr = pt(-1); var rf = ev(xr);
if (val(rf) < val(R[0])) { var xe = pt(-2); var re = ev(xe); if (val(re) < val(rf)) { P[m] = xe; R[m] = re; } else { P[m] = xr; R[m] = rf; } }
else if (val(rf) < val(R[m - 1])) { P[m] = xr; R[m] = rf; }
else { var xc = val(rf) < val(R[m]) ? pt(-0.5) : pt(0.5); var rc = ev(xc);
if (val(rc) < Math.Min(val(rf), val(R[m]))) { P[m] = xc; R[m] = rc; }
else for (int q = 1; q <= m; q++) { for (int t = 0; t < m; t++) P[q][t] = P[0][t] + 0.5 * (P[q][t] - P[0][t]); R[q] = ev(P[q]); } } }
best = R.OrderBy(r => val(r)).First(); }
r2 = 1 - best[5] / Math.Max(best[6], 1e-12); return best; }
// atraso de primeira ordem na distancia rodada (sigma * dy/ds = x - y) que leva a serie x (por roda) a serie y.
// Principal: regressao de (x - y) em dy/ds, com as series cruas, que nao e puxada pelo ruido de x; a grade (atraso aplicado a x) fica para comparar.
static string Relax(List<double[]> xs, List<double[]> ys, Func<int, int, bool> ok, double lim, out double sigma) {
double sxy = 0, sgg = 0; long nr = 0; var porRoda = new List<double>();
for (int w = 0; w < xs.Count; w++) { var x = xs[w]; var y = ys[w]; var dif = new double[N]; for (int k = 0; k < N; k++) dif[k] = x[k] - y[k]; var dm = dif; var dy = Deriv(y, 1.2 * DT); double a1 = 0, a2 = 0;
for (int k = 0; k < N; k++) { if (!ok(w, k) || Math.Abs(x[k]) > lim) continue; double g = dy[k] / Math.Max(V[k], 1); sxy += dm[k] * g; sgg += g * g; a1 += dm[k] * g; a2 += g * g; nr++; }
if (a2 > 0) porRoda.Add(a1 / a2); }
double sReg = nr > 100 && sgg > 0 ? sxy / sgg : double.NaN;
var grade = new[] { 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.6, 0.7, 0.8, 1.0, 1.2, 1.5, 2.0, 3.0 };
double melhor = double.MaxValue, rms0 = double.NaN, sGr = double.NaN; var f = new double[N];
foreach (double sig in grade) { double ss = 0; long n = 0;
for (int w = 0; w < xs.Count; w++) { var x = xs[w]; var y = ys[w];
for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1] || sig == 0) f[k] = x[k]; else { double ds = Math.Abs(V[k]) * (Tm[k] - Tm[k - 1]); f[k] = f[k - 1] + (x[k] - f[k - 1]) * Math.Min(1, ds / sig); }
if (!ok(w, k) || Math.Abs(x[k]) > lim) continue; double d = f[k] - y[k]; ss += d * d; n++; } }
if (n < 100) { sigma = double.NaN; return "poucas amostras"; }
double rms = Math.Sqrt(ss / n); if (sig == 0) rms0 = rms; if (rms < melhor) { melhor = rms; sGr = sig; } }
sigma = double.IsNaN(sReg) ? sGr : Math.Max(0, sReg);
return F(sigma, 2) + " m pela regressao (por roda " + string.Join("/", porRoda.Select(q => F(q, 2))) + "; pela grade " + F(sGr, 2) + " m: erro " + F(melhor, 4) + ", sem atraso " + F(rms0, 4) + ")"; }
// escorregamento pela cinematica do ponto de contato: derivada da posicao (amostra a amostra, sem suavizar: suavizar antes de
// projetar mistura a velocidade vertical das ondulacoes na lateral), decomposta na direcao da roda e de lado
static double[] SlipCin(int i, double R, out double[] kap, out double[] vel) {
var p = new double[3][]; var h = new double[3][]; var nn = new double[3][];
for (int j = 0; j < 3; j++) { p[j] = Deriv(Col(105 + 3 * i + j), 1.2 * DT); h[j] = Col(129 + 3 * i + j); nn[j] = Col(117 + 3 * i + j); }
var a = new double[N]; kap = new double[N]; vel = new double[N];
for (int k = 0; k < N; k++) { double nx = nn[0][k], ny = nn[1][k], nz = nn[2][k], m = Math.Sqrt(nx * nx + ny * ny + nz * nz); if (m < 0.5) { nx = 0; ny = 1; nz = 0; } else { nx /= m; ny /= m; nz /= m; }
double hx = h[0][k], hy = h[1][k], hz = h[2][k], d = hx * nx + hy * ny + hz * nz; hx -= d * nx; hy -= d * ny; hz -= d * nz; double hm = Math.Sqrt(hx * hx + hy * hy + hz * hz);
if (hm < 1e-6) continue; hx /= hm; hy /= hm; hz /= hm; double lx = ny * hz - nz * hy, ly = nz * hx - nx * hz, lz = nx * hy - ny * hx;
double vh = p[0][k] * hx + p[1][k] * hy + p[2][k] * hz, vl = p[0][k] * lx + p[1][k] * ly + p[2][k] * lz, va = Math.Max(Math.Abs(vh), 1);
a[k] = vl / va; kap[k] = (OM[i][k] * R - Math.Abs(vh)) / va; vel[k] = va; }
return a; }
static double Conf(string nome, double[] s, double[][] acc, Func<int, bool> ok) {
// so os eixos horizontais (accG[0] lateral, accG[2] longitudinal): no vertical a soma das cargas tambem correlaciona
int bj = -1; double bc = 0; for (int j = 0; j < 3; j += 2) { double c = Corr(s, acc[j], ok); if (!double.IsNaN(c) && Math.Abs(c) > Math.Abs(bc)) { bc = c; bj = j; } }
if (bj < 0) { L("  conferencia " + nome + ": sem dados"); return double.NaN; }
var xs = new List<double>(); var ys = new List<double>(); for (int k = 0; k < N; k += 3) if (ok(k)) { xs.Add(Massa * GR * acc[bj][k]); ys.Add(s[k]); }
double a, b; Reta(xs, ys, out a, out b);
L("  conferencia " + nome + ": soma das 4 rodas contra massa*g*accG[" + bj + "]: corr " + F(bc, 3) + ", inclinacao " + F(a, 3) + " (perto de 1 em modulo = forca em N, no referencial da roda)"); return bc; }
// ---------- analise ----------
static void Analisar() {
var spd = Col(7); GAS = Col(1); BRK = Col(2); STEER = Col(6); GEAR = ColI(4); FFB = Col(77);
V = new double[N]; for (int k = 0; k < N; k++) V[k] = spd[k] / 3.6;
FZ = new double[4][]; OM = new double[4][]; var sa = new double[4][]; var sr = new double[4][];
for (int i = 0; i < 4; i++) { FZ[i] = Col(18 + i); OM[i] = Col(26 + i); sa[i] = Col(164 + i); sr[i] = Col(160 + i); }
L("\n== CANAIS E CONVENCOES ==");
if (Std(FZ[0]) < 1e-3) { L("  wheelLoad constante: sem carga por roda nao da para analisar os pneus roda a roda (use o rali-analisar.ps1)"); return; }
{ var l = new List<double>(); for (int k = 0; k < N; k++) if (spd[k] < 0.36) l.Add((FZ[0][k] + FZ[1][k] + FZ[2][k] + FZ[3][k]) / GR);
Massa = l.Count > 300 ? Med(l) : double.NaN; string como = "parado";
if (double.IsNaN(Massa) || Massa < 500 || Massa > 3000) { var l2 = new List<double>(); for (int k = 0; k < N; k += 3) if (V[k] > 5) l2.Add((FZ[0][k] + FZ[1][k] + FZ[2][k] + FZ[3][k]) / GR); Massa = Med(l2); como = "andando"; }
L("  massa pela soma das cargas (" + como + "): " + F(Massa, 0) + " kg"); }
Firme = new bool[N];
{ double tS = double.NegativeInfinity; int nm = 0, nf = 0;
for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1]) tS = double.NegativeInfinity; double s = FZ[0][k] + FZ[1][k] + FZ[2][k] + FZ[3][k];
if (s < 0.4 * Massa * GR || s > 2.2 * Massa * GR) tS = Tm[k]; Firme[k] = Tm[k] - tS > 0.15; if (V[k] > 8) { nm++; if (!Firme[k]) nf++; } }
L("  carro no ar ou pancada forte (e 0,15 s depois): " + F(100.0 * nf / Math.Max(nm, 1), 1) + "% do tempo andando; fica fora"); }
// roda firme: carga acima de 300 N nos ultimos 0,25 s (logo depois de aliviar, o pneu ainda esta se recompondo)
FirmeR = new bool[4][]; for (int i = 0; i < 4; i++) { FirmeR[i] = new bool[N]; double tb = double.NegativeInfinity; for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1]) tb = double.NegativeInfinity; if (FZ[i][k] < 300) tb = Tm[k]; FirmeR[i][k] = Tm[k] - tb > 0.25; } }
Func<int, bool> mov = k => V[k] > 8 && Firme[k];
// rotacao das rodas positiva andando para a frente, em rad/s
for (int i = 0; i < 4; i++) { var l = new List<double>(); for (int k = 0; k < N; k += 5) if (V[k] > 5) l.Add(OM[i][k] * V[k]); if (Med(l) < 0) for (int k = 0; k < N; k++) OM[i][k] = -OM[i][k]; }
{ var l = new List<double>(); for (int k = 0; k < N; k += 5) if (mov(k) && Math.Abs(STEER[k]) < 0.03 && OM[0][k] > 1) l.Add(V[k] / OM[0][k]); double r = Med(l);
if (r > 0.015 && r < 0.06) { L("  rotacao das rodas parece estar em rpm: convertendo para rad/s"); for (int i = 0; i < 4; i++) for (int k = 0; k < N; k++) OM[i][k] *= Math.PI / 30; } }
double escA = 1, escK = 1;
{ var la = new List<double>(); var lk = new List<double>(); for (int k = 0; k < N; k += 3) if (mov(k)) for (int i = 0; i < 4; i++) { la.Add(Math.Abs(sa[i][k])); lk.Add(Math.Abs(sr[i][k])); }
double pa = Pct(la, 99), pk = Pct(lk, 95); if (pa > 1.6) escA = Math.PI / 180; if (pk > 3) escK = 0.01;
L("  slipAngle " + (escA == 1 ? "em radianos" : "em graus") + " (p99 " + F(pa, 3) + "); slipRatio " + (escK == 1 ? "como razao" : "em porcento") + " (p95 " + F(pk, 3) + ")"); }
TA = new double[4][]; KK = new double[4][];
for (int i = 0; i < 4; i++) { TA[i] = new double[N]; KK[i] = new double[N]; for (int k = 0; k < N; k++) { TA[i][k] = Math.Tan(Math.Max(-1.5, Math.Min(1.5, sa[i][k] * escA))); KK[i][k] = sr[i][k] * escK; } }
// escorregamento longitudinal positivo = tracionando
{ var inv = new List<string>(); for (int i = 0; i < 4; i++) { var lt = new List<double>(); var lb = new List<double>();
for (int k = 0; k < N; k += 2) { if (V[k] < 3) continue; if (GAS[k] > 0.9 && BRK[k] < 0.05) lt.Add(KK[i][k]); else if (BRK[k] > 0.5 && GAS[k] < 0.05) lb.Add(KK[i][k]); }
double s = (lt.Count > 50 ? Med(lt) : 0) - (lb.Count > 50 ? Med(lb) : 0); if (s < 0) { inv.Add(RD[i]); for (int k = 0; k < N; k++) KK[i][k] = -KK[i][k]; } }
L("  slipRatio: " + (inv.Count > 0 ? "sinal trocado em " + string.Join(" ", inv) + " para ficar positivo tracionando" : "positivo tracionando")); }
// qual dos tres canais por roda (offsets 592, 608 e 624) e a forca lateral, a longitudinal e o momento
var ch = new double[3][][]; var medR = new double[3]; var cA = new double[3]; var cK = new double[3]; var vivo = new bool[3];
for (int c = 0; c < 3; c++) { ch[c] = new double[4][]; var l = new List<double>(); double s1 = 0, s2 = 0; int nw = 0;
for (int i = 0; i < 4; i++) { var x = Col(148 + 4 * c + i); ch[c][i] = x; if (Std(x) < 1e-6) continue; vivo[c] = true; var fz = FZ[i]; var ti = TA[i]; var ki = KK[i];
for (int k = 0; k < N; k += 7) if (mov(k) && fz[k] > 300) l.Add(Math.Abs(x[k]) / fz[k]);
double a1 = Corr(x, ti, k => mov(k) && Math.Abs(ki[k]) < 0.03), a2 = Corr(x, ki, k => mov(k) && Math.Abs(ti[k]) < 0.03);
if (!double.IsNaN(a1)) s1 += Math.Abs(a1); if (!double.IsNaN(a2)) s2 += Math.Abs(a2); nw++; }
medR[c] = l.Count > 0 ? Med(l) : double.NaN; cA[c] = nw > 0 ? s1 / nw : 0; cK[c] = nw > 0 ? s2 / nw : 0;
L("  offset " + (592 + 16 * c) + ": " + (vivo[c] ? "|valor|/carga p50 " + F(medR[c], 4) + "; |corr| com a deriva " + F(cA[c], 3) + ", com o escorregamento longitudinal " + F(cK[c], 3) : "constante")); }
int iY = -1, iX = -1, iM = -1;
{ var vv = Enumerable.Range(0, 3).Where(c => vivo[c]).ToList(); if (vv.Count == 3) { iM = vv.OrderBy(c => medR[c]).First(); vv.Remove(iM); }
if (vv.Count == 2) { if (cA[vv[0]] - cK[vv[0]] >= cA[vv[1]] - cK[vv[1]]) { iY = vv[0]; iX = vv[1]; } else { iY = vv[1]; iX = vv[0]; } }
else if (vv.Count == 1) { if (cA[vv[0]] >= cK[vv[0]]) iY = vv[0]; else iX = vv[0]; } }
Func<int, string> nomeC = c => c < 0 ? "nenhum" : "offset " + (592 + 16 * c);
L("  -> forca lateral: " + nomeC(iY) + "; longitudinal: " + nomeC(iX) + "; momento de alinhamento: " + nomeC(iM));
if (iY < 0 && iX < 0) { L("  o ACR nao entrega forca por roda nestas gravacoes: use o rali-analisar.ps1"); return; }
// sinais: forca no sentido do escorregamento; momento positivo quando o rastro e positivo
if (iY >= 0) { FYw = new double[4][]; for (int i = 0; i < 4; i++) { var x = ch[iY][i]; var ki = KK[i]; double c = Corr(x, TA[i], k => mov(k) && Math.Abs(ki[k]) < 0.03); double sg = double.IsNaN(c) || c >= 0 ? 1 : -1; FYw[i] = x.Select(q => sg * q).ToArray(); } }
if (iX >= 0) { FXw = new double[4][]; for (int i = 0; i < 4; i++) { var x = ch[iX][i]; var ti = TA[i]; double c = Corr(x, KK[i], k => mov(k) && Math.Abs(ti[k]) < 0.03); double sg = double.IsNaN(c) || c >= 0 ? 1 : -1; FXw[i] = x.Select(q => sg * q).ToArray(); } }
if (iM >= 0 && iY >= 0) { MZw = new double[4][]; for (int i = 0; i < 4; i++) { var x = ch[iM][i]; var l = new List<double>();
for (int k = 0; k < N; k += 3) if (mov(k) && Math.Abs(KK[i][k]) < 0.03 && Math.Abs(FYw[i][k]) > 300) { double a = Math.Abs(Math.Atan(TA[i][k])) * 180 / Math.PI; if (a > 0.5 && a < 4) l.Add(x[k] / FYw[i][k]); }
double sg = l.Count > 30 && Med(l) < 0 ? -1 : 1; MZw[i] = x.Select(q => sg * q).ToArray(); } }
{ var acc = new[] { Col(11), Col(12), Col(13) }; Func<int, bool> reto = k => mov(k) && Math.Abs(STEER[k]) < 0.05;
if (FYw != null) { var s = new double[N]; var s0 = new double[N]; for (int k = 0; k < N; k++) { s[k] = FYw[0][k] + FYw[1][k] + FYw[2][k] + FYw[3][k]; s0[k] = ch[iY][0][k] + ch[iY][1][k] + ch[iY][2][k] + ch[iY][3][k]; } double c = Conf("lateral (valores do jogo)", s0, acc, reto); if (!(Math.Abs(c) >= 0.5)) c = Conf("lateral (no sentido da deriva)", s, acc, reto); if (!(Math.Abs(c) >= 0.5)) { L("  -> o canal lateral nao acompanha a aceleracao do carro: nao parece forca lateral; fica fora"); FYw = null; MZw = null; } }
if (FXw != null) { var s = new double[N]; var s0 = new double[N]; for (int k = 0; k < N; k++) { s[k] = FXw[0][k] + FXw[1][k] + FXw[2][k] + FXw[3][k]; s0[k] = ch[iX][0][k] + ch[iX][1][k] + ch[iX][2][k] + ch[iX][3][k]; } double c = Conf("longitudinal (valores do jogo)", s0, acc, reto); if (!(Math.Abs(c) >= 0.5)) c = Conf("longitudinal (no sentido do escorregamento)", s, acc, reto); if (!(Math.Abs(c) >= 0.5)) { L("  -> o canal longitudinal nao acompanha a aceleracao do carro: nao parece forca longitudinal; fica fora"); FXw = null; } }
if (FXw == null && FYw == null) { L("  sem forca por roda que preste: use o rali-analisar.ps1"); return; } }
for (int tr = 0; tr < NomesT.Count; tr++) { try { Trecho(tr); } catch (Exception ex) { L("ERRO no trecho " + NomesT[tr] + ": " + ex.GetType().Name + ": " + ex.Message + " @ " + (ex.StackTrace ?? "").Split('\n').FirstOrDefault()); } }
if (Resumo.Count > 0) { L("\n== RESUMO PARA O SIMULADOR (mu na carga de " + FZ0 + " N) =="); foreach (var s in Resumo) L("  " + s); }
}
static readonly string[] NB = { "<2,5 kN", "2,5-3,5 kN", "3,5-5 kN", ">5 kN" };
static int Banda(double fz) { return fz < 2500 ? 0 : fz < 3500 ? 1 : fz < 5000 ? 2 : 3; }
// sistema linear pequeno (eliminacao de Gauss com pivo); null se for singular
static double[] Resolver(double[,] M0, double[] b0) { int n = b0.Length; var M = (double[,])M0.Clone(); var b = (double[])b0.Clone();
for (int c = 0; c < n; c++) { int p = c; for (int r = c + 1; r < n; r++) if (Math.Abs(M[r, c]) > Math.Abs(M[p, c])) p = r; if (Math.Abs(M[p, c]) < 1e-12) return null;
if (p != c) { for (int q = 0; q < n; q++) { double t = M[c, q]; M[c, q] = M[p, q]; M[p, q] = t; } double tb = b[c]; b[c] = b[p]; b[p] = tb; }
for (int r = 0; r < n; r++) { if (r == c) continue; double f = M[r, c] / M[c, c]; if (f == 0) continue; for (int q = c; q < n; q++) M[r, q] -= f * M[c, q]; b[r] -= f * b[c]; } }
var x = new double[n]; for (int c = 0; c < n; c++) x[c] = b[c] / M[c, c]; return x; }
// pico pela carga (ACR 0.5): pico de cada faixa de carga com a queda fixa; expoente = inclinacao de ln(pico) em ln(carga / nominal)
// partes do modelo por amostra com os parametros ajustados: f1 = curva de base sem o mu, f2 = arado
static void Partes(Am a, bool lat, double[] g, double pOutro, double eP, double eO, out double[] f1, out double[] f2) {
int n = a.Count; f1 = new double[n]; f2 = new double[n]; double Cc = Cq(g[2]), Bc = Math.Tan(Math.PI / (2 * Cc)), np = lat ? Math.Tan(g[1] * Math.PI / 180) : g[1];
for (int j = 0; j < n; j++) { double z = Math.Max(0.2, Math.Min(3, a.fz[j] / FZ0)), u = a.x[j] / (np * (eP != 0 ? Math.Pow(z, eP) : 1)), o = pOutro > 0 ? a.o[j] / (pOutro * (eO != 0 ? Math.Pow(z, eO) : 1)) : 0, r = Math.Sqrt(u * u + o * o);
f1[j] = r > 1e-9 ? Fc(a.fz[j], g[3]) * Math.Sin(Cc * Math.Atan(Bc * r)) * u / r : 0; f2[j] = r > 1e-9 ? Suave(1, 2, r) * u / r : 0; } }
static double Expo(Am a, bool lat, double[] g, double pOutro, out string txt) {
var xs = new List<double>(); var ys = new List<double>(); var ws = new List<double>(); double rr;
var t = new StringBuilder(lat ? "   pico da deriva por faixa de carga (queda fixa):" : "   pico do escorregamento longitudinal por faixa de carga (queda fixa):");
for (int b = 0; b < 4; b++) { int bb = b; Func<int, bool> sel = j => Banda(a.fz[j]) == bb; var m = Aj(a, lat, pOutro, new[] { double.NaN, g[2], g[3], g[4] }, sel, out rr); if (m[7] < 300) continue;
double fzm = 0; int c = 0; for (int j = 0; j < a.Count; j++) if (sel(j)) { fzm += a.fz[j]; c++; } fzm /= c;
double np = lat ? Math.Tan(m[1] * Math.PI / 180) : m[1]; xs.Add(Math.Log(fzm / FZ0)); ys.Add(Math.Log(np)); ws.Add(m[7]);
t.Append("  " + NB[b] + " (media " + F(fzm, 0) + " N): " + (lat ? F(m[1], 2) + " graus" : F(m[1], 3))); }
double e = 0; if (xs.Count >= 2) { double sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0; for (int i = 0; i < xs.Count; i++) { double w = ws[i]; sw += w; sx += w * xs[i]; sy += w * ys[i]; sxx += w * xs[i] * xs[i]; sxy += w * xs[i] * ys[i]; }
double d = sw * sxx - sx * sx; if (d > 1e-9 * sw * sw) e = Math.Max(-0.5, Math.Min(1, (sw * sxy - sx * sy) / d)); }
txt = t.ToString() + (xs.Count >= 2 ? ";  expoente pelas faixas " + F(e, 3) + " (pico ~ (carga / " + FZ0 + " N) ^ expoente)" : ";  faixas de carga insuficientes");
return e; }
// aderencia pela temperatura do nucleo (ACR 0.6): mu por faixa de temperatura com a forma fixa e parabola mu = mumax * (1 - c * (T - Tideal)^2)
static void Termo(Am a, bool lat, double[] g, double pOutro, double eP, double eO, double[][] TT, out double tId, out double cT, out string txt) {
tId = double.NaN; cT = double.NaN; double rr; var tj = new double[a.Count]; for (int j = 0; j < a.Count; j++) tj[j] = TT[a.w[j]][a.k[j]];
var lt = tj.ToList(); double lo = Math.Floor(Pct(lt, 1) / 5) * 5, hi = Math.Ceiling(Pct(lt, 99) / 5) * 5, passo = Math.Max(5, Math.Ceiling((hi - lo) / 8 / 5) * 5);
var xs = new List<double>(); var ys = new List<double>(); var ws = new List<double>();
var t = new StringBuilder("   mu " + (lat ? "lateral" : "frear/acelerar") + " pela temperatura do nucleo (forma fixa):");
for (double t0 = lo; t0 < hi - 1e-9; t0 += passo) { double ta = t0, tb = t0 + passo; var m = Aj(a, lat, pOutro, new[] { g[1], g[2], g[3], g[4] }, j => tj[j] >= ta && tj[j] < tb, out rr, eP, eO); if (m[7] < 300) continue;
double tm = 0; int c = 0; for (int j = 0; j < a.Count; j++) if (tj[j] >= ta && tj[j] < tb) { tm += tj[j]; c++; } tm /= c;
xs.Add(tm); ys.Add(m[0]); ws.Add(m[7]); t.Append("  " + F(ta, 0) + "-" + F(tb, 0) + " C: " + F(m[0], 3)); }
if (xs.Count >= 3) { double sw = ws.Sum(), tc = 0; for (int i = 0; i < xs.Count; i++) tc += ws[i] * xs[i] / sw;
var M = new double[3, 3]; var b = new double[3]; for (int i = 0; i < xs.Count; i++) { double X = (xs[i] - tc) / 20; var v = new[] { 1, X, X * X }; for (int p = 0; p < 3; p++) { b[p] += ws[i] * v[p] * ys[i]; for (int q = 0; q < 3; q++) M[p, q] += ws[i] * v[p] * v[q]; } }
var d = Resolver(M, b);
if (d != null && d[2] < 0) { double Xp = -d[1] / (2 * d[2]), tp = tc + 20 * Xp, mx = d[0] - d[1] * d[1] / (4 * d[2]), c = -d[2] / (400 * mx);
double efeito = c * Math.Max((xs.Max() - tp) * (xs.Max() - tp), (xs.Min() - tp) * (xs.Min() - tp)); bool dentro = tp > xs.Min() - 15 && tp < xs.Max() + 15;
t.Append(";  maximo em " + F(tp, 0) + " C" + (dentro ? "" : " (fora da faixa medida)") + ", perde " + F(100 * c * 400, 2) + "% a 20 C da ideal");
if (dentro) { tId = tp; cT = c; if (efeito < 0.01) t.Append(" (efeito menor que 1% aqui)"); } else t.Append(" (nao desconta)"); }
else t.Append(";  sem maximo claro na faixa medida"); }
else t.Append(";  faixas de temperatura insuficientes");
txt = t.ToString(); }
static void Trecho(int tr) {
string nm = NomesT[tr]; Func<int, bool> ok = k => TrechoDe[k] == tr && V[k] > 8 && Firme[k];
L("\n== [" + nm + "] ==");
int nT = 0; for (int k = 0; k < N; k++) if (ok(k)) nT++;
L("  amostras andando acima de 29 km/h, com as 4 rodas no chao: " + nT);
if (nT < 2000) { L("  poucas amostras neste trecho"); return; }
{ var t = new StringBuilder("  pressao p50 (unidade do jogo):"); for (int i = 0; i < 4; i++) { var l = new List<double>(); var x = Col(22 + i); for (int k = 0; k < N; k += 10) if (TrechoDe[k] == tr) l.Add(x[k]); t.Append("  " + RD[i] + " " + F(Med(l), 2) + " (" + F(Pct(l, 0), 1) + ".." + F(Pct(l, 100), 1) + ")"); } L(t.ToString());
}
// temperatura do nucleo em C (o ACR da em kelvin); fixa = modelo termico desligado nesta versao
var TT = new double[4][]; var lT = new List<double>(); for (int i = 0; i < 4; i++) { TT[i] = Col(38 + i); for (int k = 0; k < N; k += 10) if (TrechoDe[k] == tr) lT.Add(TT[i][k]); }
double kel = Med(lT) > 200 ? 273.15 : 0; for (int i = 0; i < 4; i++) for (int k = 0; k < N; k++) TT[i][k] -= kel;
bool temT = lT.Count > 100 && Pct(lT, 99) - Pct(lT, 1) > 0.5; double tIni = double.NaN;
{ var t = new StringBuilder("  temperatura do nucleo p50" + (kel > 0 ? " (o jogo da em kelvin)" : "") + ":"); for (int i = 0; i < 4; i++) { var l = new List<double>(); for (int k = 0; k < N; k += 10) if (TrechoDe[k] == tr) l.Add(TT[i][k]); t.Append("  " + RD[i] + " " + F(Med(l), 1) + " C (" + F(Pct(l, 0), 0) + ".." + F(Pct(l, 100), 0) + ")"); }
if (temT) { int k0 = -1; for (int k = 0; k < N; k++) if (TrechoDe[k] == tr && V[k] > 3) { k0 = k; break; } if (k0 >= 0) { var l = new List<double>(); for (int k = k0; k < N && Tm[k] - Tm[k0] < 5; k++) if (TrechoDe[k] == tr) for (int i = 0; i < 4; i++) l.Add(TT[i][k]); tIni = Med(l); t.Append(";  na largada " + F(tIni, 1) + " C"); } }
else t.Append("  -> fixa: o modelo termico nao esta ligado nesta versao do jogo");
L(t.ToString()); }
// amostras: longitudinal com deriva ate 3 graus; lateral com escorregamento longitudinal ate 0,05
Am aX = null, aY = null;
// longitudinal so com deriva ate 1 grau quando ha amostras: com mais deriva o pico de lado entra no escorregamento
// combinado das amostras de freada/arrancada, e os dois ajustes se puxam para um ponto errado (os dois picos baixos)
double limTA = 0.0524;
if (FXw != null) { int n1 = 0; for (int k = 0; k < N; k++) { if (TrechoDe[k] != tr || V[k] < 5 || !Firme[k]) continue; for (int i = 0; i < 4; i++) if (FZ[i][k] >= 500 && Math.Abs(TA[i][k]) <= 0.0175 && Math.Abs(KK[i][k]) >= 0.002) n1++; }
if (n1 >= 3000) limTA = 0.0175;
aX = new Am(); for (int k = 0; k < N; k++) { if (TrechoDe[k] != tr || V[k] < 5 || !Firme[k]) continue;
for (int i = 0; i < 4; i++) { double q = KK[i][k]; if (FZ[i][k] < 500 || Math.Abs(TA[i][k]) > limTA || Math.Abs(q) < 0.002) continue; aX.Add(q, FZ[i][k], FXw[i][k], TA[i][k], V[k], i, k); } } }
if (FYw != null) { aY = new Am(); for (int k = 0; k < N; k++) { if (!ok(k)) continue;
for (int i = 0; i < 4; i++) { double q = TA[i][k]; if (FZ[i][k] < 500 || Math.Abs(KK[i][k]) > 0.05 || Math.Abs(q) < 0.0017) continue; aY.Add(q, FZ[i][k], FYw[i][k], KK[i][k], V[k], i, k); } } }
// dois passes: cada direcao com a correcao de escorregamento combinado pela outra
double[] lon = null, lat = null, ftY = null, ftX = null; double r2x = double.NaN, r2y = double.NaN, tpChute = Math.Tan(10 * Math.PI / 180), eY = 0, eX = 0, rr; bool arLLivre = false, livrePorErro = false;
// arado na freada/arrancada: so da para separar da queda com escorregamento entre 1x e 2x o pico; sem isso fica igual ao de lado
Func<double[]> fixoLon = () => { double kpG = lon != null ? lon[1] : 0.15; int nT = 0; for (int j = 0; j < aX.Count; j++) { double u = aX.x[j] / kpG; if (u > 1.2 && u < 1.8) nT++; }
arLLivre = livrePorErro || nT >= Math.Max(1500, aX.Count / 20); return arLLivre ? null : new[] { double.NaN, double.NaN, double.NaN, lat != null ? lat[4] : 0 }; };
Action ajustar = () => { for (int passo = 0; passo < 4; passo++) { double kp0 = lon != null ? lon[1] : double.NaN, pk0 = lat != null ? lat[1] : double.NaN;
if (aX != null && aX.Count >= 500) { double pO = lat != null ? Math.Tan(lat[1] * Math.PI / 180) : tpChute; var fxo = fixoLon(); lon = Aj(aX, false, pO, fxo, null, out r2x, eX, eY, ftX, lon);
// mesmo sem escorregamentos entre 1x e 2x o pico, se o arado livre explicar os dados bem melhor, ele fica livre
if (fxo != null) { double r2l; var rl = Aj(aX, false, pO, null, null, out r2l, eX, eY, ftX, lon); if (rl[5] < 0.8 * lon[5] - 1e-6 * lon[6]) { lon = rl; r2x = r2l; livrePorErro = true; arLLivre = true; } } }
if (aY != null && aY.Count >= 500) lat = Aj(aY, true, lon != null ? lon[1] : 0, null, null, out r2y, eY, eX, ftY, lat);
if (passo > 1 && (lon == null || Math.Abs(lon[1] - kp0) < 0.0015) && (lat == null || Math.Abs(lat[1] - pk0) < 0.15)) break; } };
// pico pela carga (ACR 0.5): varre o expoente no ajuste global e fica com o de menor erro
Func<Am, bool, double, double, double[], double[], double> varrer = (am, lt, pO, eO, ftA, g0) => { double eB = 0, sB = double.MaxValue, r2t; var memo = new Dictionary<double, double>();
Func<double, double> erro = e => { double c = Math.Round(e, 3); double v; if (memo.TryGetValue(c, out v)) return v; v = Aj(am, lt, pO, lt ? null : fixoLon(), null, out r2t, c, eO, ftA, g0)[5]; memo[c] = v; return v; };
for (int q = -2; q <= 6; q++) { double v = erro(0.1 * q); if (v < sB) { sB = v; eB = 0.1 * q; } }
foreach (double d in new[] { 0.05, 0.025 }) { double e0 = eB; foreach (double e in new[] { e0 - d, e0 + d }) { double v = erro(e); if (v < sB) { sB = v; eB = e; } } }
return Math.Round(eB, 3); };
ajustar();
// pico pela carga (ACR 0.5): expoente pelos picos de cada faixa de carga, e ajusta de novo com ele
string txtPY = "", txtPX = "", txtTY = "", txtTX = "";
for (int volta = 0; volta < 2; volta++) { double eY0 = eY, eX0 = eX;
if (lat != null) eY = varrer(aY, true, lon != null ? lon[1] : 0, eX, ftY, lat);
if (lon != null) eX = varrer(aX, false, lat != null ? Math.Tan(lat[1] * Math.PI / 180) : tpChute, eY, ftX, lon);
if (Math.Abs(eY - eY0) < 0.01 && Math.Abs(eX - eX0) < 0.01) break; ajustar(); }
// aderencia pela temperatura (ACR 0.6): se fizer diferenca, desconta em cada amostra e ajusta de novo
double tId = double.NaN, cT = double.NaN;
if (temT && lat != null) { Termo(aY, true, lat, lon != null ? lon[1] : 0, eY, eX, TT, out tId, out cT, out txtTY);
if (!double.IsNaN(cT)) { double ti = tId, ct = cT; Func<Am, double[]> fat = am => { if (am == null) return null; var f = new double[am.Count]; for (int j = 0; j < am.Count; j++) { double d = TT[am.w[j]][am.k[j]] - ti; f[j] = Math.Max(0.5, 1 - ct * d * d); } return f; };
// fica com o desconto so se ele explicar os dados: mesmo um efeito pequeno no mu, como acompanha o escorregamento
// (o pneu esquenta quando escorrega), entorta a forma da curva perto do pico se ficar de fora
Func<double> erroRel = () => lat[5] / Math.Max(lat[6], 1e-12) + (lon != null ? lon[5] / Math.Max(lon[6], 1e-12) : 0);
var latA = lat; var lonA = lon; double r2xA = r2x, r2yA = r2y, eYA = eY, eXA = eX, sseA = erroRel();
ftY = fat(aY); ftX = fat(aX); ajustar();
for (int volta = 0; volta < 2; volta++) { double eY0 = eY, eX0 = eX; eY = varrer(aY, true, lon != null ? lon[1] : 0, eX, ftY, lat);
if (lon != null) eX = varrer(aX, false, Math.Tan(lat[1] * Math.PI / 180), eY, ftX, lon); if (Math.Abs(eY - eY0) < 0.01 && Math.Abs(eX - eX0) < 0.01) break; ajustar(); }
double sseB = erroRel();
if (sseB < 0.97 * sseA) { string dec = "  -> desconta em cada amostra (o erro do ajuste cai " + F(100 * (1 - sseB / Math.Max(sseA, 1e-30)), 0) + "%)";
Termo(aY, true, lat, lon != null ? lon[1] : 0, eY, eX, TT, out tId, out cT, out txtTY); if (double.IsNaN(cT)) { tId = ti; cT = ct; } txtTY += dec; }
else { lat = latA; lon = lonA; r2x = r2xA; r2y = r2yA; eY = eYA; eX = eXA; ftY = null; ftX = null; tId = double.NaN; cT = double.NaN; txtTY += "  -> nao desconta (o erro do ajuste quase nao muda)"; } }
if (lon != null) { double t2, c2; Termo(aX, false, lon, Math.Tan(lat[1] * Math.PI / 180), eX, eY, TT, out t2, out c2, out txtTX); } }
// aderencia do chao por trecho de 8 m (manchas, cascalho solto fora da trilha): o carro escorrega mais onde o chao tem
// menos aderencia, entao as amostras alem do pico vem mais dos trechos ruins e puxam o pico e a queda para baixo. Cada
// trecho ganha um fator comum as quatro rodas (o pneu frio ou quente tambem entra nele), e o formato da curva sai so
// das diferencas dentro de cada trecho.
string txtG = "";
if (lat != null && lon != null && aY.Count >= 2000 && aX.Count >= 2000) { const double LW = 8;
var sD = new double[N]; for (int k = 1; k < N; k++) sD[k] = sD[k - 1] + (TrechoDe[k] == tr && seg[k] == seg[k - 1] ? Math.Abs(V[k]) * Math.Min(0.05, Math.Max(0, Tm[k] - Tm[k - 1])) : 0);
int nW = (int)(sD[N - 1] / LW) + 2; var fY0 = ftY; var fX0 = ftX; double[] gW = null, pesoW = null;
for (int it = 0; it < 3; it++) { double[] a1, a2, b1, b2; Partes(aY, true, lat, lon[1], eY, eX, out a1, out a2); Partes(aX, false, lon, Math.Tan(lat[1] * Math.PI / 180), eX, eY, out b1, out b2);
var sab = new double[nW]; var saa = new double[nW];
for (int j = 0; j < aY.Count; j++) { int w = (int)(sD[aY.k[j]] / LW); double f = lat[0] * a1[j] * (fY0 != null ? fY0[j] : 1), t = aY.y[j] - lat[4] * a2[j]; sab[w] += f * t; saa[w] += f * f; }
for (int j = 0; j < aX.Count; j++) { int w = (int)(sD[aX.k[j]] / LW); double f = lon[0] * b1[j] * (fX0 != null ? fX0[j] : 1), t = aX.y[j] - lon[4] * b2[j]; sab[w] += f * t; saa[w] += f * f; }
gW = new double[nW]; double sw = 0, sg = 0; for (int w = 0; w < nW; w++) { gW[w] = (sab[w] + 2.0) / (saa[w] + 2.0); sw += saa[w]; sg += saa[w] * gW[w]; }
double mg = sg / Math.Max(sw, 1e-12); for (int w = 0; w < nW; w++) gW[w] /= mg; pesoW = saa;
ftY = new double[aY.Count]; for (int j = 0; j < aY.Count; j++) ftY[j] = (fY0 != null ? fY0[j] : 1) * gW[(int)(sD[aY.k[j]] / LW)];
ftX = new double[aX.Count]; for (int j = 0; j < aX.Count; j++) ftX[j] = (fX0 != null ? fX0[j] : 1) * gW[(int)(sD[aX.k[j]] / LW)];
ajustar(); }
var lg = new List<double>(); for (int w = 0; w < nW; w++) if (pesoW[w] > 5) lg.Add(gW[w]);
if (lg.Count >= 20) txtG = "   aderencia do chao por trecho de " + F(LW, 0) + " m (" + lg.Count + " trechos com informacao): p5 " + F(Pct(lg, 5), 3) + ", p50 " + F(Pct(lg, 50), 3) + ", p95 " + F(Pct(lg, 95), 3) + " (o ajuste acima ja desconta isso)"; }
double tpY = lat != null ? Math.Tan(lat[1] * Math.PI / 180) : tpChute, kpX = lon != null ? lon[1] : 0;
if (lat != null) { Expo(aY, true, lat, kpX, out txtPY); txtPY += ";  no ajuste global: " + F(eY, 3); }
if (lon != null) { Expo(aX, false, lon, tpY, out txtPX); txtPX += ";  no ajuste global: " + F(eX, 3); }
if (lon != null) { L("  FREAR/ACELERAR (roda a roda): mu " + F(lon[0], 3) + "  pico em " + F(lon[1], 3) + "  queda " + F(lon[2], 2) + "  sensibilidade a carga " + F(lon[3], 3) + "  arado " + F(lon[4], 3) + (livrePorErro ? " (livre: igual ao de lado o erro ficava bem maior)" : arLLivre ? "" : " (igual ao de lado: faltam escorregamentos entre 1x e 2x o pico para separar da queda)") + "  (R2 " + F(r2x, 3) + ", n " + aX.Count + ", deriva ate " + (limTA < 0.02 ? "1 grau" : "3 graus") + ")");
var fx = new[] { lon[1], lon[2], lon[3], lon[4] }; var mT = Aj(aX, false, tpY, fx, j => aX.sg[j] > 0, out rr, eX, eY, ftX); var mB = Aj(aX, false, tpY, fx, j => aX.sg[j] < 0, out rr, eX, eY, ftX);
var mF = Aj(aX, false, tpY, fx, j => aX.w[j] < 2, out rr, eX, eY, ftX); var mR = Aj(aX, false, tpY, fx, j => aX.w[j] >= 2, out rr, eX, eY, ftX);
L("   mu tracionando " + F(mT[0], 3) + " (n " + mT[7] + "), freando " + F(mB[0], 3) + " (n " + mB[7] + ");  dianteiras " + F(mF[0], 3) + ", traseiras " + F(mR[0], 3)); }
else if (aX != null) L("  FREAR/ACELERAR: poucas amostras (" + aX.Count + ")");
if (lat != null) { L("  LATERAL (roda a roda): mu " + F(lat[0], 3) + "  pico em " + F(lat[1], 2) + " graus  queda " + F(lat[2], 2) + "  sensibilidade a carga " + F(lat[3], 3) + "  arado " + F(lat[4], 3) + "  (R2 " + F(r2y, 3) + ", n " + aY.Count + ")");
var fy = new[] { lat[1], lat[2], lat[3], lat[4] }; var mF = Aj(aY, true, kpX, fy, j => aY.w[j] < 2, out rr, eY, eX, ftY); var mR = Aj(aY, true, kpX, fy, j => aY.w[j] >= 2, out rr, eY, eX, ftY);
var mE = Aj(aY, true, kpX, fy, j => aY.w[j] % 2 == 0, out rr, eY, eX, ftY); var mD = Aj(aY, true, kpX, fy, j => aY.w[j] % 2 == 1, out rr, eY, eX, ftY);
L("   mu dianteiras " + F(mF[0], 3) + ", traseiras " + F(mR[0], 3) + ";  esquerdas " + F(mE[0], 3) + ", direitas " + F(mD[0], 3));
if (lon != null) L("   fator longitudinal (mu frear/acelerar / mu lateral): " + F(lon[0] / lat[0], 3)); }
else if (aY != null) L("  LATERAL: poucas amostras (" + aY.Count + ")");
if (txtTY != "") L(txtTY); if (txtTX != "") L(txtTX); if (txtG != "") L(txtG);
// curvas medidas, sem modelo
if (aY != null && aY.Count > 500) { var xs = new List<double>(); var cs = new List<int>(); var ys = new List<double>();
for (int j = 0; j < aY.Count; j++) { if (Math.Abs(aY.o[j]) > 0.02) continue; xs.Add(Math.Atan(aY.x[j]) * 180 / Math.PI); cs.Add(Banda(aY.fz[j])); ys.Add(aY.y[j]); }
Tab2("  forca lateral / carga pela deriva (graus), por faixa de carga (escorregamento longitudinal < 0,02):", new[] { 0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 17, 20, 25, 30, 40, 60, 90 }, NB, xs, cs, ys, 20, 1, 3); }
if (aX != null && aX.Count > 500) { var xs = new List<double>(); var cs = new List<int>(); var ys = new List<double>();
for (int j = 0; j < aX.Count; j++) { if (Math.Abs(aX.o[j]) > 0.0175) continue; xs.Add(aX.sg[j] * aX.x[j]); cs.Add(Banda(aX.fz[j])); ys.Add(aX.sg[j] * aX.y[j]); }
Tab2("  forca longitudinal / carga pelo escorregamento longitudinal, por faixa de carga (deriva < 1 grau):", new[] { -1, -0.6, -0.4, -0.3, -0.2, -0.15, -0.1, -0.07, -0.05, -0.03, -0.02, -0.01, 0, 0.01, 0.02, 0.03, 0.05, 0.07, 0.1, 0.15, 0.2, 0.3, 0.4, 0.6, 1 }, NB, xs, cs, ys, 20, 2, 3); }
// sensibilidade a carga e pico pela carga
if (lat != null) { var t = new StringBuilder("   lateral por faixa de carga (forma fixa, sem sensibilidade): mu");
for (int b = 0; b < 4; b++) { int bb = b; Func<int, bool> sel = j => Banda(aY.fz[j]) == bb; var m1 = Aj(aY, true, kpX, new[] { lat[1], lat[2], 0, lat[4] }, sel, out rr, eY, eX, ftY); if (m1[7] < 300) continue;
double fzm = 0; int c = 0; for (int j = 0; j < aY.Count; j++) if (sel(j)) { fzm += aY.fz[j]; c++; } fzm /= c;
t.Append("  " + NB[b] + " (media " + F(fzm, 0) + " N): " + F(m1[0], 3)); }
L(t.ToString()); L(txtPY); }
if (lon != null) { var t = new StringBuilder("   longitudinal por faixa de carga (forma fixa, sem sensibilidade): mu");
for (int b = 0; b < 4; b++) { int bb = b; Func<int, bool> sel = j => Banda(aX.fz[j]) == bb; var m1 = Aj(aX, false, tpY, new[] { lon[1], lon[2], 0, lon[4] }, sel, out rr, eX, eY, ftX); if (m1[7] < 300) continue; t.Append("  " + NB[b] + ": " + F(m1[0], 3)); }
L(t.ToString()); L(txtPX); }
if (lat != null) { var t = new StringBuilder("   mu lateral por velocidade (forma fixa):"); var fy = new[] { lat[1], lat[2], lat[3], lat[4] }; var fa = new[] { 8.0, 15, 22, 30, 40, 70 };
for (int f = 0; f + 1 < fa.Length; f++) { double lo = fa[f], hi = fa[f + 1]; var m = Aj(aY, true, kpX, fy, j => aY.v[j] >= lo && aY.v[j] < hi, out rr, eY, eX, ftY); if (m[7] >= 300) t.Append("  " + F(lo * 3.6, 0) + "-" + F(hi * 3.6, 0) + " km/h: " + F(m[0], 3)); }
L(t.ToString()); }
// escorregamento combinado: tamanho e direcao da forca contra o modelo do simulador
if (lat != null && lon != null) { double Cy = Cq(lat[2]), By = Math.Tan(Math.PI / (2 * Cy)), Cx = Cq(lon[2]), Bx = Math.Tan(Math.PI / (2 * Cx));
var xr = new List<double>(); var yr = new List<double>(); var xa = new List<double>(); var ya = new List<double>();
for (int k = 0; k < N; k++) { if (!ok(k)) continue;
for (int i = 0; i < 4; i++) { double fz = FZ[i][k]; if (fz < 500) continue; double z = Math.Max(0.2, Math.Min(3, fz / FZ0)), nx = KK[i][k] / (kpX * Math.Pow(z, eX)), ny = TA[i][k] / (tpY * Math.Pow(z, eY)); if (Math.Abs(nx) < 0.25 || Math.Abs(ny) < 0.25) continue; double r = Math.Sqrt(nx * nx + ny * ny);
double ftk = double.IsNaN(cT) ? 1 : Math.Max(0.5, 1 - cT * (TT[i][k] - tId) * (TT[i][k] - tId)), fcx = Fc(fz, lon[3]) * ftk, fcy = Fc(fz, lat[3]) * ftk, sv = Suave(1, 2, r) / r;
double fxm = lon[0] * fcx * fz * Math.Sin(Cx * Math.Atan(Bx * r)) * Math.Abs(nx) / r + lon[4] * fz * sv * Math.Abs(nx), fym = lat[0] * fcy * fz * Math.Sin(Cy * Math.Atan(By * r)) * Math.Abs(ny) / r + lat[4] * fz * sv * Math.Abs(ny);
double fxr = FXw[i][k] * Math.Sign(nx), fyr = FYw[i][k] * Math.Sign(ny); xr.Add(r); yr.Add(Math.Sqrt(fxr * fxr + fyr * fyr) / Math.Max(1, Math.Sqrt(fxm * fxm + fym * fym)));
xa.Add(Math.Atan2(Math.Abs(ny), Math.Abs(nx)) * 180 / Math.PI); ya.Add(Math.Atan2(fyr / (lat[0] * fcy), fxr / (lon[0] * fcx)) * 180 / Math.PI); } }
if (xr.Count >= 300) { L(Tab("   escorregamento combinado: forca total medida / modelo do simulador, pelo escorregamento normalizado (1 = pico):", new[] { 0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 3, 5, 10 }, xr, yr, 30, 2, 3));
L(Tab("   direcao: angulo da forca (dividida pelo mu de cada direcao) pelo angulo do escorregamento normalizado, em graus (no modelo do simulador sao iguais):", new[] { 0.0, 15, 30, 45, 60, 75, 90 }, xa, ya, 30, 0, 1)); }
else L("   poucas amostras com curva e freio/acelerador juntos (" + xr.Count + ")"); }
// torque de alinhamento das dianteiras e rastro pneumatico
if (MZw != null && aY != null) { var xs = new List<double>(); var cs = new List<int>(); var yt = new List<double>(); var ym = new List<double>();
for (int j = 0; j < aY.Count; j++) { int i = aY.w[j]; if (i >= 2 || Math.Abs(aY.o[j]) > 0.02) continue; int k = aY.k[j]; double fy = FYw[i][k]; if (Math.Abs(fy) < 300) continue;
xs.Add(Math.Atan(aY.x[j]) * 180 / Math.PI); cs.Add(Banda(aY.fz[j])); yt.Add(100 * MZw[i][k] / fy); ym.Add(MZw[i][k] * aY.sg[j]); }
var bA = new[] { 0, 0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 30, 60 };
Tab2("  rastro pneumatico das dianteiras (cm = momento / forca lateral) pela deriva (graus), por faixa de carga:", bA, NB, xs, cs, yt, 20, 1, 2);
Tab2("  momento de alinhamento das dianteiras (N.m, positivo = puxa a roda de volta) pela deriva, por faixa de carga:", bA, NB, xs, cs, ym, 20, 1, 0);
var ms = new double[N]; for (int k = 0; k < N; k++) ms[k] = MZw[0][k] + MZw[1][k];
L("  finalFF: corr com o momento de alinhamento das dianteiras " + F(Corr(FFB, ms, ok), 3) + ", com o volante " + F(Corr(FFB, STEER, ok), 3)); }
// raio efetivo (rolando em linha reta sem forca longitudinal)
var Rr = new double[4]; { var t = new StringBuilder("  raio efetivo (velocidade / rotacao, rolando em linha reta sem forca longitudinal), m:"); var xf = new List<double>(); var yR = new List<double>();
for (int i = 0; i < 4; i++) { var l = new List<double>();
for (int k = 0; k < N; k++) { if (!ok(k) || Math.Abs(STEER[k]) > 0.03 || Math.Abs(TA[i][k]) > 0.035 || OM[i][k] < 1) continue; if (FXw != null ? Math.Abs(FXw[i][k]) > 0.03 * FZ[i][k] : (GAS[k] > 0.03 || BRK[k] > 0.03)) continue;
double R = V[k] / OM[i][k]; l.Add(R); xf.Add(FZ[i][k]); yR.Add(R); } Rr[i] = Med(l); t.Append("  " + RD[i] + " " + F(Rr[i], 4)); }
L(t.ToString());
if (xf.Count > 300) { double a, b; var xc = xf.Select(q => q - FZ0).ToList(); Reta(xc, yR, out a, out b); L("   raio = " + F(b, 4) + " m + " + F(a * 1e6, 2) + " mm por kN acima de 3 kN (n " + xf.Count + ")");
L(Tab("   raio pela carga da roda (N):", new[] { 0, 1500, 2500, 3000, 3500, 4000, 5000, 7000, 1e5 }, xf, yR, 50, 0, 4)); } }
// resistencia ao rolamento: rolando sem pedal em linha reta, por marcha
double crr = double.NaN;
if (FXw != null) { var pm = new Dictionary<int, List<double>>();
for (int k = 0; k < N; k++) { if (!ok(k) || GAS[k] > 0.02 || BRK[k] > 0.02 || Math.Abs(STEER[k]) > 0.03) continue; int g = (int)GEAR[k];
for (int i = 0; i < 4; i++) { if (FZ[i][k] < 500 || Math.Abs(TA[i][k]) > 0.0175) continue; if (!pm.ContainsKey(g)) pm[g] = new List<double>(); pm[g].Add(FXw[i][k] / FZ[i][k]); } }
L("  rolando sem pedal em linha reta, forca longitudinal / carga por marcha (no ponto morto = resistencia ao rolamento): " + string.Join("  ", pm.OrderBy(x => x.Key).Where(x => x.Value.Count >= 200).Select(x => "gear " + x.Key + ": " + F(Med(x.Value), 4) + " (n " + x.Value.Count + ")")));
// ponto morto = a marcha com a menor forca; o valor inclui um pouco da desaceleracao do que gira com as rodas
var cand = pm.Where(x => x.Value.Count >= 200).OrderBy(x => Math.Abs(Med(x.Value))).Select(x => x.Key).ToList();
if (cand.Count > 0) { int g0 = cand[0]; crr = -Med(pm[g0]); var dv = Deriv(Media(V, 0.25), 0.25); var la = new List<double>(); for (int k = 0; k < N; k++) if (ok(k) && (int)GEAR[k] == g0 && GAS[k] <= 0.02 && BRK[k] <= 0.02 && Math.Abs(STEER[k]) <= 0.03) la.Add(dv[k]);
L("   no ponto morto (gear " + g0 + "): resistencia ao rolamento ~ " + F(crr, 4) + " do peso na roda, com o carro desacelerando " + F(-Med(la), 2) + " m/s2 (a desaceleracao das rodas e do que gira com elas tira um pouco desse valor)"); } }
// atraso: escorregamento pela cinematica do ponto de contato x valor do jogo; forca x curva estatica do escorregamento do jogo
double sA = double.NaN, sK = double.NaN, sFy = double.NaN, sFx = double.NaN; var cinA = new double[4][]; var cinK = new double[4][]; var cinV = new double[4][]; bool temCin = false;
if (Std(Col(105)) > 1e-3) { var kinA = new List<double[]>(); var jogA = new List<double[]>(); var kinK = new List<double[]>(); var jogK = new List<double[]>(); double cAm = 0, cKm = 0;
for (int i = 0; i < 4; i++) { double R = double.IsNaN(Rr[i]) || Rr[i] < 0.2 || Rr[i] > 0.5 ? 0.32 : Rr[i]; double[] kap, vv; var a = SlipCin(i, R, out kap, out vv); cinA[i] = a; cinK[i] = kap; cinV[i] = vv; temCin = true;
var ga = TA[i]; var gk = KK[i];
int ii = i; Func<int, bool> okw = k => ok(k) && FirmeR[ii][k]; double c1 = Corr(a, ga, okw); if (c1 < 0) for (int k = 0; k < N; k++) a[k] = -a[k]; double c2 = Corr(kap, gk, okw); if (c2 < 0) for (int k = 0; k < N; k++) kap[k] = -kap[k];
cAm += Math.Abs(c1) / 4; cKm += Math.Abs(c2) / 4; kinA.Add(a); jogA.Add(ga); kinK.Add(kap); jogK.Add(gk); }
L("  atraso do escorregamento do jogo em relacao a cinematica do ponto de contato: lateral " + Relax(kinA, jogA, (w, k) => ok(k) && FirmeR[w][k], 0.5, out sA) + " (corr " + F(cAm, 3) + ");  longitudinal " + Relax(kinK, jogK, (w, k) => ok(k) && FirmeR[w][k], 0.5, out sK) + " (corr " + F(cKm, 3) + ")"); }
if (lat != null) { var mo = new List<double[]>(); var me = new List<double[]>(); double Cc = Cq(lat[2]), Bc = Math.Tan(Math.PI / (2 * Cc));
for (int i = 0; i < 4; i++) { var m = new double[N]; var y = new double[N];
for (int k = 0; k < N; k++) { double fz = Math.Max(FZ[i][k], 1), z = Math.Max(0.2, Math.Min(3, fz / FZ0)), u = TA[i][k] / (tpY * Math.Pow(z, eY)), o = kpX > 0 ? KK[i][k] / (kpX * Math.Pow(z, eX)) : 0, r = Math.Sqrt(u * u + o * o), ftk = double.IsNaN(cT) ? 1 : Math.Max(0.5, 1 - cT * (TT[i][k] - tId) * (TT[i][k] - tId));
m[k] = r > 1e-9 ? lat[0] * ftk * Fc(fz, lat[3]) * Math.Sin(Cc * Math.Atan(Bc * r)) * u / r + lat[4] * Suave(1, 2, r) * u / r : 0; y[k] = FYw[i][k] / fz; } mo.Add(m); me.Add(y); }
L("  atraso da forca lateral em relacao a curva estatica do escorregamento do jogo: " + Relax(mo, me, (w, k) => ok(k) && FirmeR[w][k] && FZ[w][k] > 500, 3, out sFy)); }
if (lon != null) { var mo = new List<double[]>(); var me = new List<double[]>(); double Cc = Cq(lon[2]), Bc = Math.Tan(Math.PI / (2 * Cc));
for (int i = 0; i < 4; i++) { var m = new double[N]; var y = new double[N];
for (int k = 0; k < N; k++) { double fz = Math.Max(FZ[i][k], 1), z = Math.Max(0.2, Math.Min(3, fz / FZ0)), u = KK[i][k] / (kpX * Math.Pow(z, eX)), o = TA[i][k] / (tpY * Math.Pow(z, eY)), r = Math.Sqrt(u * u + o * o), ftk = double.IsNaN(cT) ? 1 : Math.Max(0.5, 1 - cT * (TT[i][k] - tId) * (TT[i][k] - tId));
m[k] = r > 1e-9 ? lon[0] * ftk * Fc(fz, lon[3]) * Math.Sin(Cc * Math.Atan(Bc * r)) * u / r + lon[4] * Suave(1, 2, r) * u / r : 0; y[k] = FXw[i][k] / fz; } mo.Add(m); me.Add(y); }
L("  atraso da forca longitudinal em relacao a curva estatica do escorregamento do jogo: " + Relax(mo, me, (w, k) => ok(k) && FirmeR[w][k] && FZ[w][k] > 500, 3, out sFx)); }
// calor no nucleo: dT/dt = aE * kW de escorregamento no contato + aR * kN x m/s rolando - (h0 + h1 * velocidade) * (T - ar)
double hE = double.NaN, hR = double.NaN, hK0 = double.NaN, hK1 = double.NaN, tAr = double.NaN;
if (temT) { var arC = Col(72); var la = new List<double>(); for (int k = 0; k < N; k += 50) if (TrechoDe[k] == tr) la.Add(arC[k]); tAr = Med(la); bool arOk = la.Count > 10 && tAr > -30 && tAr < 60; if (!arOk) tAr = 20;
var M = new double[4, 4]; var bv = new double[4]; double sy = 0, syy = 0; long nR = 0;
for (int i = 0; i < 4; i++) { double R = double.IsNaN(Rr[i]) || Rr[i] < 0.2 || Rr[i] > 0.5 ? 0.32 : Rr[i]; var pe = new double[N]; var pr = new double[N]; var c0 = new double[N]; var c1 = new double[N];
for (int k = 0; k < N; k++) { double vh, vsx, vsy; if (temCin) { vh = cinV[i][k]; vsx = cinK[i][k] * vh; vsy = cinA[i][k] * vh; } else { vh = Math.Max(V[k], 1); vsx = OM[i][k] * R - V[k]; vsy = TA[i][k] * V[k]; }
double fx = FXw != null ? FXw[i][k] : 0, fy = FYw != null ? FYw[i][k] : 0, dT = TT[i][k] - tAr;
pe[k] = (Math.Abs(fx * vsx) + Math.Abs(fy * vsy)) / 1000; pr[k] = FZ[i][k] / 1000 * Math.Abs(OM[i][k] * R); c0[k] = -dT; c1[k] = -Math.Abs(vh) * dT; }
var dTdt = Deriv(TT[i], 0.5); pe = Media(pe, 0.5); pr = Media(pr, 0.5); c0 = Media(c0, 0.5); c1 = Media(c1, 0.5);
for (int k = 0; k < N; k += 10) { if (TrechoDe[k] != tr) continue; var xr = new[] { pe[k], pr[k], c0[k], c1[k] }; double y = dTdt[k];
for (int p = 0; p < 4; p++) { bv[p] += xr[p] * y; for (int q = 0; q < 4; q++) M[p, q] += xr[p] * xr[q]; } sy += y; syy += y * y; nR++; } }
var sol = nR > 200 ? Resolver(M, bv) : null;
if (sol != null) { hE = sol[0]; hR = sol[1]; hK0 = sol[2]; hK1 = sol[3]; double sse = syy; for (int p = 0; p < 4; p++) sse -= sol[p] * bv[p]; double sst = syy - sy * sy / nR;
L("  calor no nucleo: dT/dt = " + F(hE, 4) + " C/s por kW de escorregamento no contato + " + F(hR, 5) + " C/s por kN x m/s rolando - (" + F(hK0, 5) + " + " + F(hK1, 6) + " x m/s) x (T - ar " + F(tAr, 1) + " C" + (arOk ? "" : ", suposto") + ")  (R2 " + F(1 - sse / Math.Max(sst, 1e-12), 3) + ", n " + nR + ")"); }
else L("  calor no nucleo: poucas amostras"); }
var s = new StringBuilder(nm + ":");
if (lat != null) s.Append(" mu " + F(lat[0], 3) + ", pico_graus " + F(lat[1], 2) + ", queda " + F(lat[2], 2) + ", sensibilidade_carga " + F(lat[3], 3) + ", arado " + F(lat[4], 3) + ", pico_expoente_carga " + F(eY, 3));
if (lon != null) s.Append("; frear/acelerar: mu " + F(lon[0], 3) + ", pico_long " + F(lon[1], 3) + ", queda " + F(lon[2], 2) + ", sensibilidade " + F(lon[3], 3) + ", arado_long " + F(lon[4], 3) + ", pico_long_expoente_carga " + F(eX, 3) + (lat != null ? ", fator_longitudinal " + F(lon[0] / lat[0], 3) : ""));
s.Append("; atraso do escorregamento lateral " + F(sA, 2) + " m, longitudinal " + F(sK, 2) + " m; atraso da forca lateral " + F(sFy, 2) + " m, longitudinal " + F(sFx, 2) + " m; rolamento " + F(crr, 4) + "; raio efetivo " + F(Rr.Where(q => !double.IsNaN(q)).DefaultIfEmpty(double.NaN).Average(), 4) + " m");
s.Append(temT ? "; termico: inicial " + F(tIni, 1) + " C, ideal " + F(tId, 1) + " C, perda_por_grau2 " + (double.IsNaN(cT) ? "-" : cT.ToString("0.000e+0", C)) + ", aquecimento_escorregamento " + F(hE, 4) + ", aquecimento_rolagem " + F(hR, 5) + ", resfriamento " + F(hK0, 5) + ", resfriamento_por_m_s " + F(hK1, 6) + ", ar " + F(tAr, 1) + " C" : "; termico: temperatura fixa no jogo");
Resumo.Add(s.ToString()); }
}}
'@
if (-not $Arquivos -and -not $Pasta) { $doc = [Environment]::GetFolderPath('MyDocuments'); if (-not $doc) { $doc = $HOME }; $Pasta = Join-Path $doc 'rali-telemetria' }
if ($Arquivos) { $Arquivos = @($Arquivos | ForEach-Object { $_ -split ',' } | Where-Object { $_ }) }
if (-not $Arquivos) { $Arquivos = @(Get-ChildItem -Path $Pasta -Filter 'acr_*.bin.gz' | Sort-Object Name | ForEach-Object FullName) }
if (-not $Arquivos -or $Arquivos.Count -eq 0) { throw "Nenhuma gravacao acr_*.bin.gz em $Pasta" }
$texto = [RaliPneus.A]::Rodar([string[]]$Arquivos)
if (-not $Saida) { $Saida = Join-Path (Split-Path -Parent $Arquivos[0]) ('pneus_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.txt') }
Set-Content -Path $Saida -Value $texto -Encoding UTF8
Write-Output $texto
Write-Output "Relatorio salvo em $Saida"
