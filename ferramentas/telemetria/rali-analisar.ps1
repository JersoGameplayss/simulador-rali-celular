param(
  [string]$Pasta = '',
  [string[]]$Arquivos,
  [string]$Saida
)
# Analisa as gravações acr_*.bin.gz do rali-gravar.ps1 (layout de memória do ACC).
# Só lê as gravações; escreve um relatório de texto na mesma pasta.
$ErrorActionPreference = 'Stop'
Add-Type -Language CSharp -IgnoreWarnings -TypeDefinition @'
using System; using System.Collections.Generic; using System.IO; using System.IO.Compression;
using System.Linq; using System.Text; using System.Globalization;
namespace RaliAnalise {
public static class A {
  const int NS = 200; const double GR = 9.81;
  static float[] D; static double[] Tm; static int[] Kp; static int N; static int Pas = 1; static long ContaF = 0; static long Ini0 = long.MinValue; static int[] TrechoDe;
  static StringBuilder sb; static CultureInfo C = CultureInfo.InvariantCulture;
  static void L(string s) { sb.AppendLine(s); }
  static string F(double v, int d = 2) { return double.IsNaN(v) ? "-" : v.ToString("F" + d, C); }
  static double Fv(int k, int slot) { return D[(long)Kp[k] * NS + slot]; }
  static int Iv(int k, int slot) { return BitConverter.SingleToInt32Bits(D[(long)Kp[k] * NS + slot]); }
  static double[] Col(int slot) { var r = new double[N]; for (int k = 0; k < N; k++) r[k] = Fv(k, slot); return r; }
  static double[] ColI(int slot) { var r = new double[N]; for (int k = 0; k < N; k++) r[k] = Iv(k, slot); return r; }
  static int[] seg; static Dictionary<string, string> res;
  // ---------- leitura ----------
  class Est { public double t; public string carro, pista, pneu = ""; public int maxRpm; public float maxFuel, turbo; public float[] curso = new float[4], raio = new float[4]; }
  public static string Rodar(string[] arqs) {
    sb = new StringBuilder(); res = new Dictionary<string, string>(); Ini0 = long.MinValue;
    L("RELATORIO DE TELEMETRIA DO ACR (rali-analisar.ps1)  " + DateTime.Now.ToString("yyyy-MM-dd HH:mm", C));
    int P = 0, G = 0, S = 0; long total = 0, totalG = 0;
    var cont = new List<long>();
    foreach (var a in arqs) { long n = 0, ng = 0; Ler(a, null, ref P, ref G, ref S, ref n, ref ng); cont.Add(n); total += n; totalG += ng; }
    if (total == 0) { L("Nenhum registro de fisica nas gravacoes."); return sb.ToString(); }
    Pas = (int)Math.Max(1, Math.Ceiling(total / 300000.0)); ContaF = 0; long cap = (total + Pas - 1) / Pas;
    D = new float[cap * NS]; var tAll = new double[cap]; var pid = new int[cap];
    var gT = new List<double>(); var gS = new List<int>(); var est = new List<Est>();
    var extra = new Acum(Math.Max(0, P / 4 - NS));
    long pos = 0; long t0 = long.MinValue; long freq = 1;
    foreach (var a in arqs) Ler2(a, ref pos, tAll, pid, gT, gS, est, extra, ref t0, ref freq);
    L("Arquivos: " + string.Join(", ", arqs.Select(Path.GetFileName)) + "  (P=" + P + " G=" + G + " S=" + S + ")");
    // vivo = status 2 no grafico mais recente; sem graficos, tudo
    var kept = new List<int>(); int gi = -1; int lastPid = int.MinValue; bool temG = gT.Count > 0; var stCont = new Dictionary<int, long>();
    if (Pas > 1) L("Sessao longa: usando 1 de cada " + Pas + " registros de fisica (memoria).");
    for (int i = 0; i < pos; i++) {
      while (gi + 1 < gT.Count && gT[gi + 1] <= tAll[i]) gi++;
      int st = temG ? (gi >= 0 ? gS[gi] : -1) : 2;
      stCont[st] = (stCont.ContainsKey(st) ? stCont[st] : 0) + 1;
      if (st != 2 || pid[i] == lastPid) continue;
      lastPid = pid[i]; kept.Add(i);
    }
    if (kept.Count < 1000 && temG) { L("Poucos registros com status 2 (ao vivo): usando todos."); kept = Enumerable.Range(0, (int)pos).ToList(); }
    Kp = kept.ToArray(); N = Kp.Length; Tm = new double[N];
    for (int k = 0; k < N; k++) Tm[k] = tAll[Kp[k]];
    seg = new int[N]; int sid = 0; double vivo = 0; long dpid = 0; double dtp = 0;
    for (int k = 1; k < N; k++) {
      double dt = Tm[k] - Tm[k - 1];
      if (dt > 0.1 || dt <= 0) sid++; else { vivo += dt; int dp = pid[Kp[k]] - pid[Kp[k - 1]]; if (dp > 0 && dp < 100) { dpid += dp; dtp += dt; } }
      seg[k] = sid;
    }
    L("Registros de fisica: " + total + "  ao vivo: " + N + "  tempo ao vivo: " + F(vivo, 1) + " s  trechos: " + (sid + 1));
    L("Status do grafico (contagem de registros de fisica): " + string.Join("  ", stCont.OrderBy(x => x.Key).Select(x => x.Key + "=" + x.Value)));
    L("Registros por segundo (ao vivo): " + F(N / Math.Max(vivo, 1e-9), 1) + "   passos de fisica por segundo (pelo packetId): " + F(dpid / Math.Max(dtp, 1e-9), 1));
    res["passos de fisica por segundo"] = F(dpid / Math.Max(dtp, 1e-9), 1);
    foreach (var e in est) L("Estatico t=" + F(e.t, 1) + "s carro='" + e.carro + "' pista='" + e.pista + "' maxRpm=" + e.maxRpm + " maxFuel=" + F(e.maxFuel, 1) + " turboMax=" + F(e.turbo, 2) + " cursoMax=[" + string.Join(" ", e.curso.Select(x => F(x, 3))) + "] raio=[" + string.Join(" ", e.raio.Select(x => F(x, 3))) + "]");
    if (extra.n > 0 && extra.Varia().Count > 0) L("Bytes alem de 800 que variam (offset:min..max): " + string.Join(" ", extra.Varia().Take(40)));
    try { Analisar(est); } catch (Exception ex) { L("ERRO na analise: " + ex.GetType().Name + ": " + ex.Message + " @ " + ex.StackTrace.Split('\n').FirstOrDefault()); }
    if (res.Count > 0) { L("\n== RESUMO =="); foreach (var kv in res) L("  " + kv.Key + ": " + kv.Value); }
    return sb.ToString();
  }
  class Acum { public int m; public long n; public double[] mn, mx; public Acum(int m) { this.m = m; mn = Enumerable.Repeat(double.MaxValue, m).ToArray(); mx = Enumerable.Repeat(double.MinValue, m).ToArray(); }
    public void Add(byte[] b, int off) { n++; for (int j = 0; j < m; j++) { double v = BitConverter.ToSingle(b, off + 4 * j); if (double.IsNaN(v)) continue; if (v < mn[j]) mn[j] = v; if (v > mx[j]) mx[j] = v; } }
    public List<string> Varia() { var r = new List<string>(); for (int j = 0; j < m; j++) if (mx[j] > mn[j]) r.Add((800 + 4 * j) + ":" + mn[j].ToString("G4", CultureInfo.InvariantCulture) + ".." + mx[j].ToString("G4", CultureInfo.InvariantCulture)); return r; } }
  static Stream Abrir(string a) { return new GZipStream(new BufferedStream(File.OpenRead(a), 1 << 20), CompressionMode.Decompress); }
  static bool LerTudo(Stream s, byte[] b, int n) { int o = 0; while (o < n) { int r = s.Read(b, o, n - o); if (r <= 0) return false; o += r; } return true; }
  static void Cab(Stream s, out long freq, out long ini, out int P, out int G, out int S) {
    var h = new byte[36]; if (!LerTudo(s, h, 36) || Encoding.ASCII.GetString(h, 0, 8) != "RALITEL1") throw new Exception("cabecalho invalido");
    freq = BitConverter.ToInt64(h, 8); ini = BitConverter.ToInt64(h, 16); P = BitConverter.ToInt32(h, 24); G = BitConverter.ToInt32(h, 28); S = BitConverter.ToInt32(h, 32);
  }
  static void Ler(string a, object x, ref int P, ref int G, ref int S, ref long n, ref long ng) {
    using (var s = Abrir(a)) { long fq, ini; Cab(s, out fq, out ini, out P, out G, out S); var h = new byte[9]; var b = new byte[Math.Max(P, Math.Max(G, S))];
      try { while (LerTudo(s, h, 9)) { int len = h[0] == 1 ? P : h[0] == 2 ? G : h[0] == 3 ? S : -1; if (len < 0 || !LerTudo(s, b, len)) break; if (h[0] == 1) n++; else if (h[0] == 2) ng++; } }
      catch (InvalidDataException) { } catch (IOException) { } }
  }
  static string WStr(byte[] b, int off, int max) { var c = new StringBuilder(); for (int i = 0; i < max; i++) { char ch = (char)BitConverter.ToUInt16(b, off + 2 * i); if (ch == 0) break; c.Append(ch); } return c.ToString(); }
  static void Ler2(string a, ref long pos, double[] tAll, int[] pid, List<double> gT, List<int> gS, List<Est> est, Acum extra, ref long t0, ref long freq) {
    using (var s = Abrir(a)) { long ini; int P, G, S; Cab(s, out freq, out ini, out P, out G, out S); var h = new byte[9]; var b = new byte[Math.Max(P, Math.Max(G, S))];
      long tsF = long.MinValue; if (Ini0 == long.MinValue) Ini0 = ini;
      try { while (LerTudo(s, h, 9)) { int len = h[0] == 1 ? P : h[0] == 2 ? G : h[0] == 3 ? S : -1; if (len < 0 || !LerTudo(s, b, len)) break;
          long ts = BitConverter.ToInt64(h, 1); if (t0 == long.MinValue) t0 = ts; if (tsF == long.MinValue) tsF = ts; double t = (ini - Ini0) / 1e7 + (ts - tsF) / (double)freq;
          if (h[0] == 1) { if (ContaF++ % Pas == 0) { if (pos >= tAll.Length) break; int m = Math.Min(NS, P / 4); for (int j = 0; j < m; j++) D[pos * NS + j] = BitConverter.ToSingle(b, 4 * j);
            tAll[pos] = t; pid[pos] = BitConverter.ToInt32(b, 0); if (extra.m > 0) extra.Add(b, 800); pos++; } }
          else if (h[0] == 2) { gT.Add(t); gS.Add(BitConverter.ToInt32(b, 4)); }
          else if (h[0] == 3 && S >= 460) { var e = new Est { t = t, carro = WStr(b, 68, 33), pista = WStr(b, 134, 33), maxRpm = BitConverter.ToInt32(b, 412), maxFuel = BitConverter.ToSingle(b, 416), turbo = BitConverter.ToSingle(b, 452) };
            for (int i = 0; i < 4; i++) { e.curso[i] = BitConverter.ToSingle(b, 420 + 4 * i); e.raio[i] = BitConverter.ToSingle(b, 436 + 4 * i); } if (S >= 754) e.pneu = WStr(b, 688, 33);
            if (est.Count == 0 || est[est.Count - 1].carro != e.carro || est[est.Count - 1].pista != e.pista) est.Add(e); } } }
      catch (InvalidDataException) { } catch (IOException) { } }
  }
  // ---------- utilidades ----------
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
  static double[] Media(double[] x, double h) { var r = new double[N]; int a = 0, b = 0; double s = 0; // soma da janela [a,b]
    for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1]) { a = k; b = k; s = x[k]; }
      while (b + 1 < N && seg[b + 1] == seg[k] && Tm[b + 1] - Tm[k] <= h) { b++; s += x[b]; }
      while (Tm[k] - Tm[a] > h) { s -= x[a]; a++; }
      r[k] = s / (b - a + 1); } return r; }
  static string Tab(string titulo, double[] bordas, List<double> xs, List<double> ys, int minN, int dx, int dy) {
    var t = new StringBuilder(titulo + "\n"); int nb = bordas.Length - 1; var gr = new List<double>[nb]; for (int i = 0; i < nb; i++) gr[i] = new List<double>();
    for (int i = 0; i < xs.Count; i++) { int j = Array.BinarySearch(bordas, xs[i]); if (j < 0) j = ~j - 1; if (j >= 0 && j < nb) gr[j].Add(ys[i]); }
    for (int i = 0; i < nb; i++) if (gr[i].Count >= minN) t.Append("  " + F(bordas[i], dx) + ".." + F(bordas[i + 1], dx) + ": " + F(Med(gr[i]), dy) + "  (p25 " + F(Pct(gr[i], 25), dy) + ", p75 " + F(Pct(gr[i], 75), dy) + ", n " + gr[i].Count + ")\n");
    return t.ToString().TrimEnd('\n'); }
  static readonly string[] RD = { "FL", "FR", "RL", "RR" };
  static bool[] Firme; // sem roda no ar nem pancada (e 0,25 s depois)
  static readonly string[] CAMPOS = { "packetId:0:1:i", "gas:4:1", "brake:8:1", "fuel:12:1", "gear:16:1:i", "rpms:20:1:i", "steerAngle:24:1", "speedKmh:28:1", "velocity:32:3", "accG:44:3", "wheelSlip:56:4", "wheelLoad:72:4", "wheelsPressure:88:4", "wheelAngularSpeed:104:4", "tyreWear:120:4", "tyreDirtyLevel:136:4", "tyreCoreTemp:152:4", "camberRAD:168:4", "suspensionTravel:184:4", "drs:200:1", "tc:204:1", "heading:208:1", "pitch:212:1", "roll:216:1", "cgHeight:220:1", "carDamage:224:5", "tyresOut:244:1:i", "pitLimiter:248:1:i", "abs:252:1", "kersCharge:256:1", "kersInput:260:1", "autoShifter:264:1:i", "rideHeight:268:2", "turboBoost:276:1", "ballast:280:1", "airDensity:284:1", "airTemp:288:1", "roadTemp:292:1", "localAngularVel:296:3", "finalFF:308:1", "performanceMeter:312:1", "engineBrake:316:1:i", "ers:320:4:i", "kersKJ:336:1", "drsAvail:340:2:i", "brakeTemp:348:4", "clutch:364:1", "tyreTempI:368:4", "tyreTempM:384:4", "tyreTempO:400:4", "isAI:416:1:i", "tyreContactPoint:420:12", "tyreContactNormal:468:12", "tyreContactHeading:516:12", "brakeBias:564:1", "localVelocity:568:3", "P2P:580:2:i", "currentMaxRpm:588:1:i", "mz:592:4", "fx:608:4", "fy:624:4", "slipRatio:640:4", "slipAngle:656:4", "tcInAction:672:1:i", "absInAction:676:1:i", "suspensionDamage:680:4", "tyreTemp:696:4", "waterTemp:712:1", "brakePressure:716:4", "brakeCompound:732:2:i", "padLife:740:4", "discLife:756:4", "ignitionOn:772:1:i", "starter:776:1:i", "engineRunning:780:1:i", "kerbVib:784:1", "slipVib:788:1", "gVib:792:1", "absVib:796:1" };
  // ---------- análise ----------
  static void Analisar(List<Est> est) {
    // canais vivos
    var vivos = new List<string>(); var parados = new List<string>();
    foreach (var c in CAMPOS) { var p = c.Split(':'); int off = int.Parse(p[1]), n = int.Parse(p[2]); bool ii = p.Length > 3;
      double sdMax = 0; double v0 = 0, vmin = double.MaxValue, vmax = double.MinValue;
      for (int e = 0; e < n; e++) { var x = ii ? ColI(off / 4 + e) : Col(off / 4 + e); double sd = Std(x); if (sd > sdMax) sdMax = sd; v0 = x[0]; foreach (var q in x) { if (q < vmin) vmin = q; if (q > vmax) vmax = q; } }
      if (sdMax > 1e-6) vivos.Add(p[0] + "[" + F(vmin, 3) + ".." + F(vmax, 3) + "]"); else parados.Add(p[0] + "=" + F(v0, 3)); }
    L("\n== CANAIS ==\nVariam: " + string.Join(", ", vivos) + "\nConstantes: " + string.Join(", ", parados));
    var spd = Col(7); var gas = Col(1); var brk = Col(2); var steer = Col(6); var gear = ColI(4); var rpm = ColI(5);
    var lv = new[] { Col(142), Col(143), Col(144) }; var acc = new[] { Col(11), Col(12), Col(13) }; var lav = new[] { Col(74), Col(75), Col(76) };
    var load = new double[4][]; var susp = new double[4][]; var w = new double[4][]; var sa = new double[4][]; var sr = new double[4][];
    for (int i = 0; i < 4; i++) { load[i] = Col(18 + i); susp[i] = Col(46 + i); w[i] = Col(26 + i); sa[i] = Col(164 + i); sr[i] = Col(160 + i); }
    var pitch = Col(53); var heading = Col(52);
    Func<int, bool> mov = k => spd[k] > 18;
    // --- convenções ---
    L("\n== CONVENCOES ==");
    int fi = -1; double fc = 0; for (int i = 0; i < 3; i++) { double c = Corr(lv[i], spd, mov); if (!double.IsNaN(c) && Math.Abs(c) > Math.Abs(fc)) { fc = c; fi = i; } }
    var v = new double[N];
    if (fi >= 0 && Math.Abs(fc) > 0.7) { double sg = Math.Sign(fc); for (int k = 0; k < N; k++) v[k] = sg * lv[fi][k]; L("Velocidade para frente = " + (sg < 0 ? "-" : "") + "localVelocity[" + fi + "] (corr " + F(fc, 3) + ")"); }
    else { for (int k = 0; k < N; k++) v[k] = spd[k] / 3.6; L("localVelocity nao serve; usando speedKmh/3.6"); }
    var dv = Deriv(Media(v, 0.05), 0.08);
    double steerMax = 0; foreach (var s in steer) steerMax = Math.Max(steerMax, Math.Abs(s));
    L("steerAngle: max |valor| = " + F(steerMax, 3) + (steerMax <= 1.05 ? " (entrada normalizada -1..1)" : " (nao normalizado: unidade a conferir)"));
    // giro (guinada)
    var hdU = new double[N]; for (int k = 0; k < N; k++) { hdU[k] = heading[k]; if (k > 0 && seg[k] == seg[k - 1]) { double d = heading[k] - heading[k - 1]; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; hdU[k] = hdU[k - 1] + d; } }
    var dhd = Deriv(hdU, 0.05);
    var sv = new double[N]; for (int k = 0; k < N; k++) sv[k] = steer[k] * v[k];
    int yi = -1; double yc = 0; for (int i = 0; i < 3; i++) { double c = Corr(lav[i], sv, mov); if (!double.IsNaN(c) && Math.Abs(c) > Math.Abs(yc)) { yc = c; yi = i; } }
    var r = new double[N];
    if (yi >= 0 && Math.Abs(yc) > 0.3) { double sg = Math.Sign(yc); for (int k = 0; k < N; k++) r[k] = sg * lav[yi][k]; L("Guinada (positivo = lado do steer positivo) = " + (sg < 0 ? "-" : "") + "localAngularVel[" + yi + "] (corr com steer*v " + F(yc, 3) + "; corr com d(heading)/dt " + F(Corr(lav[yi], dhd, mov), 3) + ")"); }
    else { double c = Corr(dhd, sv, mov); double sg = double.IsNaN(c) ? 1 : Math.Sign(c); for (int k = 0; k < N; k++) r[k] = sg * dhd[k]; L("Guinada pela derivada do heading (corr " + F(c, 3) + ")"); }
    var dr = Deriv(Media(r, 0.05), 0.08);
    // aceleração longitudinal e lateral (do accG), calibradas por regressão
    int li = -1; double lc = 0; for (int i = 0; i < 3; i++) { double c = Corr(acc[i], dv, mov); if (!double.IsNaN(c) && Math.Abs(c) > Math.Abs(lc)) { lc = c; li = i; } }
    var rv = new double[N]; for (int k = 0; k < N; k++) rv[k] = r[k] * v[k];
    int ti = -1; double tc = 0; for (int i = 0; i < 3; i++) { if (i == li) continue; double c = Corr(acc[i], rv, mov); if (!double.IsNaN(c) && Math.Abs(c) > Math.Abs(tc)) { tc = c; ti = i; } }
    var aLat = new double[N]; var aLon = new double[N]; double escLon = 0;
    { var xs = new List<double>(); var ys = new List<double>(); for (int k = 0; k < N; k += 3) if (mov(k)) { xs.Add(dv[k]); ys.Add(acc[li < 0 ? 0 : li][k]); } double a, b; Reta(xs, ys, out a, out b);
      L("Aceleracao longitudinal: accG[" + li + "] (corr com dv/dt " + F(lc, 3) + "; inclinacao accG/(dv/dt) = " + F(a, 4) + ", ou seja " + (Math.Abs(Math.Abs(a) * GR - 1) < 0.3 ? "em g" : "unidade a conferir") + ")");
      if (Math.Abs(Math.Abs(a) * GR - 1) < 0.15) a = Math.Sign(a) / GR; escLon = a;
      for (int k = 0; k < N; k++) aLon[k] = li >= 0 && Math.Abs(a) > 1e-6 ? acc[li][k] / a : dv[k]; }
    { var xs = new List<double>(); var ys = new List<double>(); for (int k = 0; k < N; k += 3) if (mov(k) && Math.Abs(dr[k]) < 0.5) { xs.Add(rv[k]); ys.Add(acc[ti < 0 ? 0 : ti][k]); } double a, b; Reta(xs, ys, out a, out b);
      double esc = Math.Abs(escLon) > 1e-6 ? Math.Abs(escLon) : Math.Abs(a); double sg = Math.Sign(a);
      L("Aceleracao lateral: accG[" + ti + "] (corr com guinada*v " + F(tc, 3) + "; inclinacao " + F(a, 4) + "; usando a mesma unidade do longitudinal)");
      for (int k = 0; k < N; k++) aLat[k] = ti >= 0 && esc > 1e-6 ? sg * acc[ti][k] / esc : rv[k]; }
    // velocidade lateral
    var vl = new double[N]; { int bi = -1; double bs = 0; for (int i = 0; i < 3; i++) if (i != fi) { double s = Std(lv[i]); if (s > bs) { bs = s; bi = i; } }
      if (bi >= 0) { var dvl = Deriv(Media(lv[bi], 0.03), 0.05); var res = new double[N]; for (int k = 0; k < N; k++) res[k] = aLat[k] - r[k] * v[k]; double c = Corr(dvl, res, mov); double sg = double.IsNaN(c) ? 1 : Math.Sign(c);
        for (int k = 0; k < N; k++) vl[k] = sg * lv[bi][k]; L("Velocidade lateral = " + (sg < 0 ? "-" : "") + "localVelocity[" + bi + "] (corr " + F(c, 3) + ")"); } }
    // rodas: sinal da rotação
    for (int i = 0; i < 4; i++) { var l = new List<double>(); for (int k = 0; k < N; k += 7) if (mov(k)) l.Add(w[i][k] * v[k]); if (Med(l) < 0) for (int k = 0; k < N; k++) w[i][k] = -w[i][k]; }
    var wm = new double[N]; for (int k = 0; k < N; k++) wm[k] = 0.25 * (w[0][k] + w[1][k] + w[2][k] + w[3][k]);
    // --- geometria pelos pontos de contato ---
    L("\n== GEOMETRIA (pontos de contato) ==");
    var cp = new double[12][]; for (int j = 0; j < 12; j++) cp[j] = Col(105 + j);
    Func<int, int, int, double> dist = (k, a2, b2) => Math.Sqrt(Math.Pow(cp[3 * a2][k] - cp[3 * b2][k], 2) + Math.Pow(cp[3 * a2 + 1][k] - cp[3 * b2 + 1][k], 2) + Math.Pow(cp[3 * a2 + 2][k] - cp[3 * b2 + 2][k], 2));
    double Lwb = double.NaN, tf = double.NaN, tr = double.NaN;
    { var eb = new List<double>(); var bf = new List<double>(); var bt = new List<double>();
      for (int k = 0; k < N; k += 5) { if (Math.Abs(steer[k]) > 0.03 * Math.Max(steerMax, 1e-3) || load.Any(x => x[k] < 300)) continue;
        double mx = 0.5 * (cp[0][k] + cp[3][k]) - 0.5 * (cp[6][k] + cp[9][k]), my = 0.5 * (cp[1][k] + cp[4][k]) - 0.5 * (cp[7][k] + cp[10][k]), mz = 0.5 * (cp[2][k] + cp[5][k]) - 0.5 * (cp[8][k] + cp[11][k]);
        eb.Add(Math.Sqrt(mx * mx + my * my + mz * mz)); bf.Add(dist(k, 0, 1)); bt.Add(dist(k, 2, 3)); }
      Lwb = Med(eb); tf = Med(bf); tr = Med(bt);
      res["entre-eixos / bitolas (m)"] = F(Lwb, 3) + " / " + F(tf, 3) + " / " + F(tr, 3);
      L("Entre-eixos " + F(Lwb, 3) + " m  bitola dianteira " + F(tf, 3) + " m  traseira " + F(tr, 3) + " m  (n " + eb.Count + ")"); }
    if (double.IsNaN(Lwb) || Lwb < 1.5 || Lwb > 4) Lwb = 2.52;
    // --- rampa, inclinação lateral e atitude da carroceria: a gravidade no plano da estrada ---
    L("\n== RAMPA E INCLINACAO (gravidade no plano da estrada) ==");
    var sTh = new double[N]; var sPh = new double[N]; bool temRampa = false; double[][] fwM = null, ldM = null; // frente e lado (do steer positivo) do plano medio da estrada, no mundo
    if (Std(cp[0]) > 1e-3 && Std(cp[2]) > 1e-3) {
      // eixo vertical do mundo: aquele em que os 4 pontos de contato menos se espalham
      int up = 1; double best = double.MaxValue;
      for (int j = 0; j < 3; j++) { double s = 0; int n = 0; for (int k = 0; k < N; k += 17) { double mn = double.MaxValue, mx = double.MinValue; for (int i = 0; i < 4; i++) { double q = cp[3 * i + j][k]; if (q < mn) mn = q; if (q > mx) mx = q; } s += mx - mn; n++; } if (n > 0 && s / n < best) { best = s / n; up = j; } }
      var nrm = Col(117 + up); var lnr = new List<double>(); for (int k = 0; k < N; k += 13) lnr.Add(nrm[k]); double nUp = Med(lnr); bool upNormal = Math.Abs(nUp) > 0.5; double sgUp = nUp < -0.5 ? -1 : 1;
      // frente e lado pelos pontos de contato (rodas 0 FL, 1 FR, 2 RL, 3 RR)
      var fw = new double[3][]; var rg = new double[3][]; for (int j = 0; j < 3; j++) { fw[j] = new double[N]; rg[j] = new double[N]; }
      for (int k = 0; k < N; k++) { double nfw = 0, nrg = 0; for (int j = 0; j < 3; j++) { fw[j][k] = 0.5 * (cp[j][k] + cp[3 + j][k] - cp[6 + j][k] - cp[9 + j][k]); rg[j][k] = 0.5 * (cp[3 + j][k] + cp[9 + j][k] - cp[j][k] - cp[6 + j][k]); nfw += fw[j][k] * fw[j][k]; nrg += rg[j][k] * rg[j][k]; }
        nfw = Math.Sqrt(nfw); nrg = Math.Sqrt(nrg); for (int j = 0; j < 3; j++) { fw[j][k] = nfw > 0.5 ? fw[j][k] / nfw : 0; rg[j][k] = nrg > 0.5 ? rg[j][k] / nrg : 0; } }
      // lado do steer positivo: para onde a frente gira quando a guinada e positiva
      var dfr = new double[N]; { var d0 = Deriv(Media(fw[0], 0.05), 0.08); var d1 = Deriv(Media(fw[1], 0.05), 0.08); var d2 = Deriv(Media(fw[2], 0.05), 0.08); for (int k = 0; k < N; k++) dfr[k] = d0[k] * rg[0][k] + d1[k] * rg[1][k] + d2[k] * rg[2][k]; }
      double cR = Corr(r, dfr, mov); double sR = double.IsNaN(cR) || cR >= 0 ? 1 : -1;
      var th = new double[N]; var ph = new double[N]; for (int k = 0; k < N; k++) { th[k] = sgUp * fw[up][k]; ph[k] = sgUp * sR * rg[up][k]; }
      th = Media(th, 0.25); ph = Media(ph, 0.25);
      fwM = new double[3][]; ldM = new double[3][]; for (int j = 0; j < 3; j++) { fwM[j] = Media(fw[j], 0.25); ldM[j] = Media(rg[j], 0.25); for (int k = 0; k < N; k++) ldM[j][k] *= sR; }
      // carroceria em relacao a estrada, pelos cursos da suspensao: nariz para baixo (+) e lado do steer positivo para cima (+)
      double tw = double.IsNaN(tf) ? 1.46 : (double.IsNaN(tr) ? tf : 0.5 * (tf + tr)); if (tw < 0.8 || tw > 2.5) tw = 1.46;
      var pd = new double[N]; var pe = new double[N]; bool suspViva = Std(susp[0]) > 1e-6;
      if (suspViva) for (int k = 0; k < N; k++) { pd[k] = (susp[0][k] + susp[1][k] - susp[2][k] - susp[3][k]) / (2 * Lwb); pe[k] = sR * (susp[0][k] + susp[2][k] - susp[1][k] - susp[3][k]) / (2 * tw); }
      Func<double[], double[]> S = x => Media(Media(x, 0.05), 0.08); // a mesma janela da derivada
      var pdM = S(pd); var peM = S(pe);
      // o que o accG mede alem da aceleracao do movimento: a gravidade (rampa) e a inclinacao da carroceria?
      var dvlg = Deriv(Media(vl, 0.05), 0.08); var aLonM = S(aLon); var aLatM = S(aLat);
      var rvl = new double[N]; var rvv = new double[N]; for (int k = 0; k < N; k++) { rvl[k] = r[k] * vl[k]; rvv[k] = r[k] * v[k]; } rvl = S(rvl); rvv = S(rvv);
      Func<int, bool> boa = k => v[k] > 8 && load[0][k] > 300 && load[1][k] > 300 && load[2][k] > 300 && load[3][k] > 300 && Math.Abs(dr[k]) < 1;
      var gth = new List<double>(); var gph = new List<double>(); for (int k = 0; k < N; k += 5) if (boa(k)) { gth.Add(GR * th[k]); gph.Add(GR * ph[k]); }
      Func<List<double>, double> sdl = l => { if (l.Count == 0) return 0; double m = l.Average(); return Math.Sqrt(Math.Max(0, l.Select(x => (x - m) * (x - m)).Average())); };
      double sdT = sdl(gth), sdP = sdl(gph); bool usaT = sdT >= 0.1, usaP = sdP >= 0.1;
      int iT = usaT ? 1 : -1, iB = suspViva ? (usaT ? 2 : 1) : -1, iP = usaP ? 1 : -1, iR = suspViva ? (usaP ? 2 : 1) : -1;
      var Xl = new List<double[]>(); var Yl = new List<double>(); var Xt = new List<double[]>(); var Yt = new List<double>();
      for (int k = 0; k < N; k += 5) { if (!boa(k)) continue; double aK = dv[k] - rvl[k], tK = dvlg[k] + rvv[k];
        var xl = new List<double> { 1 }; if (usaT) xl.Add(GR * th[k]); if (suspViva) xl.Add(GR * pdM[k]); Xl.Add(xl.ToArray()); Yl.Add(aLonM[k] - aK);
        var xt = new List<double> { 1 }; if (usaP) xt.Add(GR * ph[k]); if (suspViva) xt.Add(GR * peM[k]); Xt.Add(xt.ToArray()); Yt.Add(aLatM[k] - tK); }
      var lt = new List<double>(); var lp = new List<double>(); for (int k = 0; k < N; k += 7) if (v[k] > 3) { lt.Add(th[k] * 100); lp.Add(ph[k] * 100); }
      L("  eixo vertical do mundo: " + "xyz"[up] + (sgUp < 0 ? " (para cima e negativo)" : "") + " (" + (upNormal ? "pela normal do contato" : "normal do contato morta; sentido pela fisica") + "); lado do steer positivo = " + (sR > 0 ? "rodas 1 e 3 (FR, RR)" : "rodas 0 e 2 (FL, RL)"));
      if (lt.Count > 0) L("  rampa (%): p5 " + F(Pct(lt, 5), 1) + "  p50 " + F(Pct(lt, 50), 1) + "  p95 " + F(Pct(lt, 95), 1) + "   inclinacao lateral, lado do steer positivo para cima (%): p5 " + F(Pct(lp, 5), 1) + "  p50 " + F(Pct(lp, 50), 1) + "  p95 " + F(Pct(lp, 95), 1));
      double b1 = 1, b2 = 0, g1 = 1, g2 = 0; string dl = "poucas amostras", dt2 = "poucas amostras";
      Func<List<double[]>, double[], double[], int, double> efeito = (X, b, se, j) => { if (se == null || j < 0) return 0; double t = Math.Abs(b[j]) / Math.Max(se[j], 1e-12); if (t < 10) return 0; double s = 0; foreach (var x in X) s += b[j] * x[j] * b[j] * x[j]; return Math.Sqrt(s / X.Count) > 0.05 ? b[j] : 0; };
      if (Yl.Count >= 500 && Xl[0].Length > 1) { double[] se; var bl = MQse(Xl, Yl, out se);
        if (bl != null) { dl = "residuo accG - cinematica:" + (usaT ? " rampa x" + F(bl[iT], 2) + " (+-" + F(se[iT], 2) + ")" : " estrada quase plana") + (suspViva ? ", arfagem da carroceria x" + F(bl[iB], 2) + " (+-" + F(se[iB], 2) + ")" : "") + ", n " + Yl.Count;
          if (usaT) { double b1r = bl[iT];
            if (Math.Abs(b1r + 1) < 0.35) { sgUp = -sgUp; for (int k = 0; k < N; k++) { th[k] = -th[k]; ph[k] = -ph[k]; } b1r = -b1r; dl += "; sentido de cima trocado pela fisica"; }
            b1 = Math.Abs(b1r - 1) < 0.35 ? 1 : (Math.Abs(b1r) < 0.35 ? 0 : Math.Max(0, Math.Min(1, b1r)));
            if (b1 == 0 && !upNormal) { var X3 = new List<double[]>(); var Y3 = new List<double>(); for (int k = 0; k < N; k += 5) if (boa(k) && gas[k] < 0.03 && brk[k] < 0.03) { X3.Add(new[] { 1, v[k] * v[k], GR * th[k] }); Y3.Add(dv[k] - r[k] * vl[k]); }
              if (Y3.Count >= 300) { var b3 = MQ(X3, Y3); if (b3 != null && b3[2] > 0.3) { sgUp = -sgUp; for (int k = 0; k < N; k++) { th[k] = -th[k]; ph[k] = -ph[k]; } dl += "; sentido de cima trocado (rolando sem pedal a rampa saiu x" + F(b3[2], 2) + ")"; } } } }
          b2 = efeito(Xl, bl, se, iB); } }
      if (Yt.Count >= 500 && Xt[0].Length > 1) { double[] se; var bt = MQse(Xt, Yt, out se);
        if (bt != null) { dt2 = "residuo accG - cinematica:" + (usaP ? " inclinacao x" + F(bt[iP], 2) + " (+-" + F(se[iP], 2) + ")" : " estrada quase sem inclinacao lateral") + (suspViva ? ", rolagem da carroceria x" + F(bt[iR], 2) + " (+-" + F(se[iR], 2) + ")" : "") + ", n " + Yt.Count;
          if (usaP) { double g1r = bt[iP]; if (Math.Abs(g1r + 1) < 0.35) { for (int k = 0; k < N; k++) ph[k] = -ph[k]; g1r = -g1r; dt2 += "; lado trocado pela fisica"; }
            g1 = Math.Abs(g1r - 1) < 0.35 ? 1 : (Math.Abs(g1r) < 0.35 ? 0 : Math.Max(0, Math.Min(1, g1r))); }
          g2 = efeito(Xt, bt, se, iR); } }
      for (int k = 0; k < N; k++) { aLon[k] += (1 - b1) * GR * th[k] - b2 * GR * pd[k]; aLat[k] += (1 - g1) * GR * ph[k] - g2 * GR * pe[k]; sTh[k] = th[k]; sPh[k] = ph[k]; }
      temRampa = true;
      Func<double, double, bool, string> desc = (b, c, usa) => (!usa ? "estrada plana nessa direcao: tanto faz se o accG inclui a gravidade" : b == 1 ? "accG ja inclui a gravidade (forca especifica, como um acelerometro)" : b == 0 ? "accG e so a aceleracao do movimento: somo a parte da gravidade" : "accG com parte da gravidade (x" + F(b, 2) + ")") + (c != 0 ? "; medido no referencial da carroceria: desconto a inclinacao dela em relacao a estrada (x" + F(c, 2) + ")" : "");
      L("  longitudinal: " + dl + "\n   -> " + desc(b1, b2, usaT)); L("  lateral: " + dt2 + "\n   -> " + desc(g1, g2, usaP));
      res["accG: gravidade e carroceria (lon; lat)"] = F(b1, 2) + ", " + F(b2, 2) + "; " + F(g1, 2) + ", " + F(g2, 2);
      res["rampa p5/p95 (%)"] = lt.Count > 0 ? F(Pct(lt, 5), 1) + " / " + F(Pct(lt, 95), 1) : "?"; }
    else L("  pontos de contato constantes: sem rampa medida (usa o pitch do carro, se der)");
    // --- parado ---
    L("\n== PARADO (cargas por roda) ==");
    double massa = double.NaN, ffr = double.NaN; var cargaEst = new double[4]; var cursoEst = new double[4];
    { var jan = new List<int[]>(); int ini = -1;
      for (int k = 0; k <= N; k++) { bool p = k < N && spd[k] < 0.36 && Math.Abs(dv[k]) < 0.3 && (ini < 0 || seg[k] == seg[ini]);
        if (p && ini < 0) ini = k; if ((!p || k == N) && ini >= 0) { if (Tm[k - 1] - Tm[ini] >= 1.0) jan.Add(new[] { ini, k - 1 }); ini = -1; if (p && k < N) ini = k; } }
      Func<int[], double> rj = j => { double s = 0; for (int k = j[0]; k <= j[1]; k++) s += sTh[k]; return s / (j[1] - j[0] + 1); };
      Func<int[], double> rb = j => { double s = 0; for (int k = j[0]; k <= j[1]; k++) s += sPh[k]; return s / (j[1] - j[0] + 1); };
      Func<int[], double> cosT = j => temRampa ? Math.Sqrt(Math.Max(0.5, 1 - rj(j) * rj(j) - rb(j) * rb(j))) : 1;
      if (temRampa) { var pl = jan.Where(j => Math.Abs(rj(j)) < 0.02 && Math.Abs(rb(j)) < 0.02).ToList(); if (pl.Count > 0 && pl.Count < jan.Count) { L("  usando so as " + pl.Count + " de " + jan.Count + " janelas em terreno plano (rampa e inclinacao lateral < 2%)"); jan = pl; }
        else if (pl.Count == 0 && jan.Count > 0) L("  nenhuma janela parada em terreno plano: a divisao frente/tras e esquerda/direita sai torta pela rampa (veja rampa e inclinacao de cada janela)"); }
      var somas = new List<double>(); var fr = new List<double>(); var cg = new List<double>[4]; var cs = new List<double>[4]; for (int i = 0; i < 4; i++) { cg[i] = new List<double>(); cs[i] = new List<double>(); }
      foreach (var j in jan.Take(8)) { double[] m = new double[4], s2 = new double[4]; int n = 0; double pt = 0; for (int k = j[0]; k <= j[1]; k++) { n++; pt += pitch[k]; for (int i = 0; i < 4; i++) { m[i] += load[i][k]; s2[i] += susp[i][k]; } }
        for (int i = 0; i < 4; i++) { m[i] /= n; s2[i] /= n; cg[i].Add(m[i]); cs[i].Add(s2[i]); } double soma = m.Sum(); somas.Add(soma / cosT(j)); fr.Add((m[0] + m[1]) / soma);
        L("  t=" + F(Tm[j[0]], 1) + "s dur " + F(Tm[j[1]] - Tm[j[0]], 1) + "s  carga FL/FR/RL/RR = " + string.Join("/", m.Select(x => F(x, 0))) + " N  soma " + F(soma, 0) + "  curso(mm) " + string.Join("/", s2.Select(x => F(x * 1000, 1))) + "  pitch " + F(pt / n, 4) + (temRampa ? "  rampa " + F(rj(j) * 100, 1) + "%  inclinacao lateral " + F(rb(j) * 100, 1) + "%" : "")); }
      if (jan.Count == 0) L("  nenhuma janela parada de 1 s");
      else { for (int i = 0; i < 4; i++) { cargaEst[i] = Med(cg[i]); cursoEst[i] = Med(cs[i]); } double sm = Med(somas); massa = sm / GR; ffr = Med(fr);
        res["massa (kg) e frente (%)"] = F(massa, 0) + " e " + F(ffr * 100, 1); res["carga parado FL/FR/RL/RR (N)"] = string.Join("/", cargaEst.Select(x => F(x, 0)));
        L("  Mediana: soma " + F(sm, 0) + " N -> massa " + F(massa, 0) + " kg (se a carga for em N); frente " + F(ffr * 100, 1) + "%  esquerda " + F((cargaEst[0] + cargaEst[2]) / cargaEst.Sum() * 100, 1) + "%"); } }
    if (!double.IsNaN(massa) && massa > 50 && massa < 400) { L("  a soma das cargas parece estar em kg: convertendo para N"); for (int i = 0; i < 4; i++) { for (int k = 0; k < N; k++) load[i][k] *= GR; cargaEst[i] *= GR; } massa *= GR; }
    if (double.IsNaN(massa) || massa < 500 || massa > 3000) { massa = 1230; L("  (massa usada nas contas: 1230 kg, valor padrao)"); }
    Firme = new bool[N]; { double tS = double.NegativeInfinity; int nm = 0, nf = 0; for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1]) tS = double.NegativeInfinity; double sl = load[0][k] + load[1][k] + load[2][k] + load[3][k];
        if (sl < 0.4 * massa * GR || sl > 2.2 * massa * GR) tS = Tm[k]; Firme[k] = Tm[k] - tS > 0.15; if (v[k] > 8) { nm++; if (!Firme[k]) nf++; } }
      L("  carro no ar ou pancada forte (carga total fora de 40% a 220% do peso) e 0,15 s depois: " + F(100.0 * nf / Math.Max(nm, 1), 1) + "% do tempo andando; fica fora das contas de aderencia"); }
    if (fwM != null) { var nn = new double[12][]; for (int j = 0; j < 12; j++) nn[j] = Col(117 + j); double sd = 0; for (int j = 0; j < 12; j++) sd = Math.Max(sd, Std(nn[j]));
      bool porRoda = false; { var dif = new List<double>(); for (int k = 0; k < N; k += 11) dif.Add(Math.Abs(nn[0][k] - nn[3][k]) + Math.Abs(nn[2][k] - nn[5][k]) + Math.Abs(nn[0][k] - nn[6][k]) + Math.Abs(nn[2][k] - nn[8][k])); porRoda = Pct(dif, 90) > 0.004; }
      if (sd > 0.002 && porRoda) { var cl = new List<double>(); var ct = new List<double>();
        for (int k = 0; k < N; k++) { double nl0 = 0, nt0 = 0; for (int i2 = 0; i2 < 4; i2++) { double nf = 0, ns = 0, nm2 = 0; for (int j = 0; j < 3; j++) { double q = nn[3 * i2 + j][k]; nf += q * fwM[j][k]; ns += q * ldM[j][k]; nm2 += q * q; } nm2 = Math.Sqrt(nm2); if (nm2 < 0.5) continue; double fz = Math.Max(0, load[i2][k]); nl0 += fz * nf / nm2; nt0 += fz * ns / nm2; }
          nl0 /= massa; nt0 /= massa; aLon[k] -= nl0; aLat[k] -= nt0; if (v[k] > 8 && k % 7 == 0) { cl.Add(nl0); ct.Add(nt0); } }
        L("  normais inclinadas pelas ondulacoes (descontadas da forca dos pneus): longitudinal media " + F(cl.Average(), 3) + " m/s2, p5..p95 " + F(Pct(cl, 5), 2) + ".." + F(Pct(cl, 95), 2) + ";  lateral media " + F(ct.Average(), 3) + ", p5..p95 " + F(Pct(ct, 5), 2) + ".." + F(Pct(ct, 95), 2)); }
      else L("  normal do contato igual nas 4 rodas ou constante: sem desconto das ondulacoes"); }
    if (double.IsNaN(ffr)) { var l = new List<double>(); for (int k = 0; k < N; k += 5) if (v[k] > 5 && Math.Abs(aLon[k]) < 0.3 && Math.Abs(aLat[k]) < 0.3) l.Add((load[0][k] + load[1][k]) / (load[0][k] + load[1][k] + load[2][k] + load[3][k])); ffr = Med(l); if (double.IsNaN(ffr)) ffr = 0.56; L("  frente rodando reto: " + F(ffr * 100, 1) + "%"); }
    // --- raio da roda ---
    L("\n== RAIO DA RODA (rolando sem acelerar nem frear) ==");
    double R = double.NaN;
    { var todos = new List<double>(); var por = new List<double>[4]; for (int i = 0; i < 4; i++) por[i] = new List<double>();
      for (int k = 0; k < N; k++) { if (v[k] < 8 || gas[k] > 0.03 || brk[k] > 0.03 || Math.Abs(steer[k]) > 0.05 * Math.Max(steerMax, 1e-3) || Math.Abs(aLat[k]) > 1) continue;
        for (int i = 0; i < 4; i++) if (w[i][k] > 1) { por[i].Add(v[k] / w[i][k]); todos.Add(v[k] / w[i][k]); } }
      R = Med(todos); res["raio efetivo (m)"] = F(R, 4); L("  " + string.Join("  ", Enumerable.Range(0, 4).Select(i => RD[i] + " " + F(Med(por[i]), 4))) + "  -> raio efetivo " + F(R, 4) + " m (n " + todos.Count + ")"); }
    if (!double.IsNaN(R) && R > 0.015 && R < 0.06) { L("  rotacao das rodas parece estar em rpm: convertendo para rad/s"); for (int i = 0; i < 4; i++) for (int k = 0; k < N; k++) w[i][k] *= Math.PI / 30; for (int k = 0; k < N; k++) wm[k] *= Math.PI / 30; R *= 30 / Math.PI; L("  raio efetivo corrigido " + F(R, 4) + " m"); res["raio efetivo (m)"] = F(R, 4); }
    if (double.IsNaN(R) || R < 0.2 || R > 0.5) { R = 0.32; L("  (raio usado nas contas: 0.32 m)"); }
    // --- marchas ---
    L("\n== MARCHAS (relacao total motor/roda = rpm / rotacao media das 4 rodas) ==");
    var rel = new double[N]; for (int k = 0; k < N; k++) rel[k] = wm[k] > 3 ? rpm[k] * Math.PI / 30 / wm[k] : double.NaN;
    var relG = new Dictionary<int, double>(); var soltos = new List<Tuple<int, int>>(); var info = new Dictionary<int, string>();
    foreach (int g in gear.Select(x => (int)x).Distinct().OrderBy(x => x)) { var l = new List<double>(); double vmax = 0, rmax = 0; for (int k = 0; k < N; k++) if ((int)gear[k] == g && v[k] > 2 && rpm[k] > 1200 && !double.IsNaN(rel[k])) { l.Add(rel[k]); vmax = Math.Max(vmax, v[k]); rmax = Math.Max(rmax, rpm[k]); }
      if (l.Count < 100) continue; double moda = Moda(l); var perto = l.Where(x => Math.Abs(x / moda - 1) < 0.015).ToList(); double fr = (double)perto.Count / l.Count;
      if (fr < 0.5) { soltos.Add(Tuple.Create(g, l.Count)); continue; }
      relG[g] = Med(perto); info[g] = "(" + F(100 * fr, 0) + "% das amostras a 1,5%; n " + l.Count + ")  vel. max " + F(vmax * 3.6, 0) + " km/h  rpm max " + F(rmax, 0); }
    int neutro = soltos.Count > 0 ? soltos.OrderByDescending(x => x.Item2).First().Item1 : (gear.Any(x => (int)x == 1) && !relG.ContainsKey(1) ? 1 : int.MinValue);
    var ordem = relG.OrderByDescending(x => x.Value).Select(x => x.Key).ToList();
    for (int i = 0; i < ordem.Count; i++) { int g = ordem[i]; L("  " + (i + 1) + "a marcha (gear=" + g + "): relacao " + F(relG[g], 3) + "  " + info[g]); res["marcha " + (i + 1)] = F(relG[g], 3); }
    L("  ponto morto: gear=" + (neutro == int.MinValue ? "nao achado" : neutro.ToString()));
    for (int i = 1; i < ordem.Count; i++) L("  degrau " + i + "a->" + (i + 1) + "a: " + F(relG[ordem[i - 1]] / relG[ordem[i]], 3));
    { var lr = new List<double>(); for (int k = 0; k < N; k += 3) if (gas[k] > 0.9 && v[k] > 5 && Math.Abs(steer[k]) < 0.03 * Math.Max(steerMax, 1e-3)) { double f = w[0][k] + w[1][k], t = w[2][k] + w[3][k]; if (f > 2) lr.Add(t / f); }
      L("  rotacao traseira/dianteira acelerando reto: " + F(Med(lr), 4) + " (p10 " + F(Pct(lr, 10), 4) + ", p90 " + F(Pct(lr, 90), 4) + ")"); }
    double rpmMax = 0; foreach (var x in rpm) rpmMax = Math.Max(rpmMax, x); L("  rpm maximo gravado " + F(rpmMax, 0));
    var desdeTroca = new double[N]; for (int k = 0; k < N; k++) desdeTroca[k] = (k == 0 || seg[k] != seg[k - 1]) ? 0 : ((int)gear[k] != (int)gear[k - 1] ? 0 : desdeTroca[k - 1] + (Tm[k] - Tm[k - 1]));
    Func<int, bool> engr = k => { int g = (int)gear[k]; return relG.ContainsKey(g) && !double.IsNaN(rel[k]) && Math.Abs(rel[k] / relG[g] - 1) < 0.015; };
    // --- rolagem livre em ponto morto: arrasto ---
    L("\n== ROLANDO EM PONTO MORTO (arrasto e resistencia) ==");
    double c0 = double.NaN, c2 = double.NaN, kp = 0; bool temArr = false;
    { var X = new List<double[]>(); var Y = new List<double>(); var sp = new double[N]; for (int k = 0; k < N; k++) sp[k] = temRampa ? sTh[k] : Math.Sin(pitch[k]);
      for (int k = 0; k < N; k += 2) if ((int)gear[k] == neutro && v[k] > 5 && gas[k] < 0.03 && brk[k] < 0.03 && Math.Abs(steer[k]) < 0.05 * Math.Max(steerMax, 1e-3) && Math.Abs(aLat[k]) < 1) { X.Add(new[] { 1, v[k] * v[k], massa * GR * sp[k] }); Y.Add(-massa * dv[k]); }
      if (Y.Count >= 300) { var b = MQ(X, Y);
        if (b != null) { temArr = true; c0 = b[0]; c2 = b[1]; kp = b[2];
          var vv = X.Select(x => Math.Sqrt(x[1])).ToList(); double v10 = Pct(vv, 10), v90 = Pct(vv, 90); bool estreita = v90 / Math.Max(v10, 1) < 1.5;
          L("  faixa de velocidade " + F(v10 * 3.6, 0) + "-" + F(v90 * 3.6, 0) + " km/h" + (estreita ? " (estreita: separa mal o rolamento do ar)" : ""));
          L("  ajuste livre: F = " + F(b[0], 0) + " N + " + F(b[1], 3) + " * v^2  (CdA ~ " + F(2 * b[1] / 1.2, 2) + " m2 com ar a 1.2; rolamento ~ " + F(b[0] / (massa * GR), 3) + " do peso); termo de rampa x" + F(b[2], 2) + (temRampa ? " (o esperado e 1)" : "") + " (n " + Y.Count + ")");
          if (estreita || temRampa) { var X2 = new List<double[]>(); var Y2 = new List<double>();
            for (int i = 0; i < Y.Count; i++) { var lin = new List<double>(); double yy = Y[i]; if (estreita) yy -= 0.015 * massa * GR; else lin.Add(1); lin.Add(X[i][1]); if (temRampa) yy -= X[i][2]; else lin.Add(X[i][2]); X2.Add(lin.ToArray()); Y2.Add(yy); }
            var b2 = MQ(X2, Y2); if (b2 != null) { int j = 0; c0 = estreita ? 0.015 * massa * GR : b2[j++]; c2 = b2[j++]; kp = temRampa ? 1 : b2[j];
              L("  usado nas contas abaixo: F = " + F(c0, 0) + " N + " + F(c2, 3) + " * v^2 (CdA ~ " + F(2 * c2 / 1.2, 2) + ")" + (estreita ? ", rolamento fixo em 0.015 do peso" : "") + (temRampa ? ", rampa dos pontos de contato com coeficiente 1" : ", termo de rampa x" + F(kp, 2))); } } } }
      else L("  poucas amostras em ponto morto (" + Y.Count + "); usando F = 0.015*peso + 0.51*v^2"); }
    if (!temArr) { c0 = 0.015 * massa * GR; c2 = 0.51; kp = temRampa ? 1 : 0; }
    var spitch = new double[N]; for (int k = 0; k < N; k++) spitch[k] = temRampa ? massa * GR * sTh[k] : kp * massa * GR * Math.Sin(pitch[k]);
    var spA = new double[N]; if (!temRampa) Array.Copy(spitch, spA, N); // com a rampa medida, o accG ja foi corrigido
    // --- motor ---
    L("\n== MOTOR (torque efetivo, ja com perdas da transmissao; inercia das rodas suposta 1.1 kg.m2 cada) ==");
    var dwm = Deriv(Media(wm, 0.05), 0.08);
    { const double Iw = 1.1; var bins = new List<int>(); var rows = new List<double[]>();
      for (int k = 0; k < N; k++) { if (gas[k] < 0.97 || !engr(k) || desdeTroca[k] < 0.3 || v[k] < 3 || rpm[k] < 1500 || Math.Abs(steer[k]) > 0.05 * Math.Max(steerMax, 1e-3)) continue;
        double Ng = relG[(int)gear[k]]; double Fx = massa * dv[k] + c0 + c2 * v[k] * v[k] + spitch[k]; bins.Add((int)(rpm[k] / 250)); rows.Add(new[] { Ng, -Ng * Ng * dwm[k], Fx * R + 4 * Iw * dwm[k], gear[k] }); }
      int ng = rows.Select(x => (int)x[3]).Distinct().Count();
      if (rows.Count < 200) L("  poucas amostras com acelerador a fundo e embreagem engatada (" + rows.Count + ")");
      else { var ub = bins.Distinct().OrderBy(x => x).ToList(); var idx = new Dictionary<int, int>(); for (int i = 0; i < ub.Count; i++) idx[ub[i]] = i;
        double Ie = 0.15; bool est2 = false;
        if (ng >= 2) { int m = ub.Count + 1; var X = new List<double[]>(); var Y = new List<double>(); for (int i = 0; i < rows.Count; i++) { var x = new double[m]; x[idx[bins[i]]] = rows[i][0]; x[m - 1] = rows[i][1]; X.Add(x); Y.Add(rows[i][2]); }
          var b = MQ(X, Y); if (b != null) L("  inercia do motor pela regressao: " + F(b[m - 1], 3) + " kg.m2"); if (b != null && b[m - 1] > 0.02 && b[m - 1] < 1.5) { Ie = b[m - 1]; est2 = true; } }
        L("  inercia do motor (com volante e embreagem): " + F(Ie, 3) + " kg.m2 " + (est2 ? "(estimada cruzando " + ng + " marchas)" : "(suposta: " + (ng < 2 ? "falta acelerar a fundo em marchas diferentes)" : "a regressao saiu fora da faixa)")));
        var tb = new Dictionary<int, List<double>>(); for (int i = 0; i < rows.Count; i++) { double T = (rows[i][2] - Ie * rows[i][1]) / rows[i][0]; if (!tb.ContainsKey(bins[i])) tb[bins[i]] = new List<double>(); tb[bins[i]].Add(T); }
        { double bt = 0, br = 0, bp = 0, bpr = 0; foreach (var kv in tb) if (kv.Value.Count >= 20 && Pct(kv.Value, 75) - Pct(kv.Value, 25) < 0.25 * Math.Abs(Med(kv.Value))) { double T = Med(kv.Value), rr = (kv.Key + 0.5) * 250, Pw = T * rr * Math.PI / 30 / 735.5; if (T > bt) { bt = T; br = rr; } if (Pw > bp) { bp = Pw; bpr = rr; } }
          res["torque max efetivo"] = F(bt, 0) + " N.m a ~" + F(br, 0) + " rpm"; res["potencia max efetiva"] = F(bp, 0) + " cv a ~" + F(bpr, 0) + " rpm"; res["inercia do motor (kg.m2)"] = F(Ie, 3) + (est2 ? " (estimada)" : " (suposta)"); }
        foreach (var kv in tb.OrderBy(x => x.Key)) if (kv.Value.Count >= 20) { double T = Med(kv.Value), rr = (kv.Key + 0.5) * 250; L("  " + F(kv.Key * 250, 0) + "-" + F(kv.Key * 250 + 250, 0) + " rpm: " + F(T, 0) + " N.m  " + F(T * rr * Math.PI / 30 / 735.5, 0) + " cv  (p25 " + F(Pct(kv.Value, 25), 0) + ", p75 " + F(Pct(kv.Value, 75), 0) + ", n " + kv.Value.Count + ")"); }
        // freio motor
        var fb = new Dictionary<int, List<double>>(); for (int k = 0; k < N; k++) { if (gas[k] > 0.02 || brk[k] > 0.02 || !engr(k) || v[k] < 5 || Math.Abs(steer[k]) > 0.05 * Math.Max(steerMax, 1e-3)) continue; double Ng = relG[(int)gear[k]];
          double Fx = massa * dv[k] + c0 + c2 * v[k] * v[k] + spitch[k]; double T = (Fx * R + (4 * Iw + Ie * Ng * Ng) * dwm[k]) / Ng; int bk = (int)(rpm[k] / 500); if (!fb.ContainsKey(bk)) fb[bk] = new List<double>(); fb[bk].Add(T); }
        if (fb.Count > 0) L("  freio motor (acelerador solto, engatado): " + string.Join("  ", fb.OrderBy(x => x.Key).Where(x => x.Value.Count >= 20).Select(x => F(x.Key * 500 + 250, 0) + "rpm " + F(Med(x.Value), 0) + "N.m")));
        // atraso do turbo: tempo até 63% e 90% do torque da curva depois de pisar fundo
        var curva = tb.Where(x => x.Value.Count >= 20).ToDictionary(x => x.Key, x => Med(x.Value)); var t63 = new List<double>(); var t90 = new List<double>();
        for (int k = 1; k < N; k++) { if (!(gas[k] > 0.95 && gas[k - 1] < 0.95)) continue; int k0 = k; while (k0 > 0 && seg[k0 - 1] == seg[k] && Tm[k] - Tm[k0 - 1] < 0.3 && gas[k0 - 1] >= 0.1) k0--; if (gas[Math.Max(0, k0 - 1)] > 0.1) continue;
          double a63 = double.NaN, a90 = double.NaN; for (int j = k; j < N && seg[j] == seg[k] && Tm[j] - Tm[k] < 4 && gas[j] > 0.95; j++) { if (!engr(j) || v[j] < 3) continue; int bk = (int)(rpm[j] / 250); if (!curva.ContainsKey(bk)) continue; double Ng = relG[(int)gear[j]];
            double Fx = massa * dv[j] + c0 + c2 * v[j] * v[j] + spitch[j]; double T = (Fx * R + (4 * Iw + Ie * Ng * Ng) * dwm[j]) / Ng; double q = T / curva[bk]; if (double.IsNaN(a63) && q >= 0.63) a63 = Tm[j] - Tm[k]; if (double.IsNaN(a90) && q >= 0.9) { a90 = Tm[j] - Tm[k]; break; } }
          if (!double.IsNaN(a63)) t63.Add(a63); if (!double.IsNaN(a90)) t90.Add(a90); }
        L("  resposta ao pisar fundo: 63% do torque em " + F(Med(t63), 2) + " s, 90% em " + F(Med(t90), 2) + " s (eventos " + t63.Count + "/" + t90.Count + ")"); }
      // tempo de troca a fundo
      var pos2 = new Dictionary<int, int>(); for (int i = 0; i < ordem.Count; i++) pos2[ordem[i]] = i;
      var tt = new List<double>(); for (int k = 1; k < N; k++) { int ga = (int)gear[k - 1], gb = (int)gear[k]; if (ga == gb || gas[k] < 0.5 || seg[k] != seg[k - 1]) continue; int pa = -1, pb = -1; for (int j = k - 1; j >= 0 && Tm[k] - Tm[j] < 1 && seg[j] == seg[k]; j--) if (pos2.ContainsKey((int)gear[j])) { pa = pos2[(int)gear[j]]; break; } if (!pos2.ContainsKey(gb)) { for (int j = k; j < N && Tm[j] - Tm[k] < 1; j++) if (pos2.ContainsKey((int)gear[j])) { pb = pos2[(int)gear[j]]; break; } } else pb = pos2[gb]; if (pa < 0 || pb != pa + 1) continue; int a = k - 1; while (a > 0 && seg[a - 1] == seg[k] && !engr(a)) a--; int b = k; while (b < N - 1 && seg[b + 1] == seg[k] && !engr(b) && Tm[b] - Tm[k] < 2) b++; if (engr(a) && engr(b)) tt.Add(Tm[b] - Tm[a]); }
      if (tt.Count > 0) L("  troca para cima a fundo (fim de uma marcha ao engate da outra): " + F(Med(tt), 3) + " s (n " + tt.Count + ")"); }
    // --- freada e tração em linha reta ---
    L("\n== FREADA E TRACAO EM LINHA RETA (forca total / carga total) ==");
    var srm = new double[N]; for (int k = 0; k < N; k++) srm[k] = 0.25 * (sr[0][k] + sr[1][k] + sr[2][k] + sr[3][k]);
    bool srViva = Std(srm) > 1e-4; if (srViva) { double c = Corr(srm, aLon, k => v[k] > 5 && Math.Abs(steer[k]) < 0.03 * Math.Max(steerMax, 1e-3)); if (c < 0) for (int k = 0; k < N; k++) srm[k] = -srm[k]; L("  slipRatio: sinal " + (c < 0 ? "invertido" : "direto") + " (corr com acel. " + F(c, 3) + ")"); }
    var trechos = Trechos(est);
    foreach (var tr2 in trechos) { var mb = new List<double>(); var kb = new List<double>(); var mt = new List<double>(); var kt = new List<double>(); var dec = new List<double>();
      for (int k = 0; k < N; k++) { if (TrechoDe[k] != (int)tr2.Item2 || v[k] < 4 || Math.Abs(steer[k]) > 0.03 * Math.Max(steerMax, 1e-3) || Math.Abs(aLat[k]) > 1) continue; double sl = load[0][k] + load[1][k] + load[2][k] + load[3][k]; if (sl < 1000 || !Firme[k]) continue;
        double Fx = massa * dv[k] + c0 + c2 * v[k] * v[k] + spitch[k];
        if (brk[k] > 0.8 && gas[k] < 0.05) { mb.Add(-Fx / sl); kb.Add(srm[k]); dec.Add(-dv[k] / GR); } else if (gas[k] > 0.95 && brk[k] < 0.05) { mt.Add(Fx / sl); kt.Add(srm[k]); } }
      res["[" + tr2.Item1 + "] mu freando p50/p90; acelerando p90"] = F(Med(mb), 3) + "/" + F(Pct(mb, 90), 3) + "; " + F(Pct(mt, 90), 3);
      L(" [" + tr2.Item1 + "] freando forte: mu p50 " + F(Med(mb), 3) + " p90 " + F(Pct(mb, 90), 3) + " max(p99) " + F(Pct(mb, 99), 3) + "  desaceleracao p90 " + F(Pct(dec, 90), 2) + " g (n " + mb.Count + ");  acelerando a fundo: mu p50 " + F(Med(mt), 3) + " p90 " + F(Pct(mt, 90), 3) + " (n " + mt.Count + ")");
      if (srViva && mb.Count > 100) L(Tab("  mu na freada pelo slipRatio medio das 4 rodas:", new[] { -1.0, -0.5, -0.3, -0.2, -0.15, -0.1, -0.07, -0.05, -0.03, -0.02, -0.01, 0 }, kb, mb, 15, 2, 3));
      if (srViva && mt.Count > 100) L(Tab("  mu acelerando pelo slipRatio medio:", new[] { 0, 0.01, 0.02, 0.03, 0.05, 0.07, 0.1, 0.15, 0.2, 0.3, 0.5, 1.0 }, kt, mt, 15, 2, 3)); }
    // --- lateral por eixo ---
    L("\n== ADERENCIA APARENTE POR EIXO (divisao por equilibrio de giro; inclui o efeito dos diferenciais, mostra o equilibrio do carro) ==");
    var alf = new double[2][]; bool saViva = Std(sa[0]) > 1e-5;
    double dirMaxG = double.NaN;
    var del = Esterco(steer, steerMax, load, ref dirMaxG);
    if (saViva) { double p99 = 0; { var l = new List<double>(); for (int k = 0; k < N; k += 5) l.Add(Math.Abs(sa[0][k])); p99 = Pct(l, 99); } double esc = p99 < 1.6 ? 180 / Math.PI : 1; L("  slipAngle em " + (esc > 1 ? "radianos" : "graus") + " (p99 |FL| " + F(p99, 3) + ")");
      for (int e = 0; e < 2; e++) { alf[e] = new double[N]; for (int k = 0; k < N; k++) alf[e][k] = esc * 0.5 * (sa[2 * e][k] + sa[2 * e + 1][k]); } }
    else { L("  slipAngle constante: deriva calculada pela cinematica (entre-eixos " + F(Lwb, 3) + ")"); double a2 = Lwb * (1 - ffr), b2 = Lwb * ffr;
      for (int e = 0; e < 2; e++) alf[e] = new double[N]; for (int k = 0; k < N; k++) { double vx = Math.Max(v[k], 1); alf[0][k] = (Math.Atan2(vl[k] + a2 * r[k], vx) - (del != null ? del[k] : 0)) * 180 / Math.PI; alf[1][k] = Math.Atan2(vl[k] - b2 * r[k], vx) * 180 / Math.PI; } }
    for (int e = 0; e < 2; e++) { double c = Corr(alf[e], aLat, k => v[k] > 8); if (c < 0) for (int k = 0; k < N; k++) alf[e][k] = -alf[e][k]; }
    var bord = new[] { 0, 0.5, 1, 1.5, 2, 2.5, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 40, 60, 90 };
    foreach (var tr2 in trechos) for (int e = 0; e < 2; e++) { var xs = new List<double>(); var ys = new List<double>();
        for (int k = 0; k < N; k++) { if (TrechoDe[k] != (int)tr2.Item2 || v[k] < 8 || Math.Abs(dr[k]) > 0.3 || Math.Abs(dv[k]) > 1.5) continue; double fz = load[2 * e][k] + load[2 * e + 1][k]; if (fz < 500 || !Firme[k]) continue;
          double mu = massa * aLat[k] * (e == 0 ? ffr : 1 - ffr) / fz; double a = alf[e][k]; if (a < 0) { a = -a; mu = -mu; } xs.Add(a); ys.Add(mu); }
        if (xs.Count > 200) { var gb2 = new Dictionary<int, List<double>>(); for (int i = 0; i < xs.Count; i++) { int j = Array.BinarySearch(bord, xs[i]); if (j < 0) j = ~j - 1; if (j < 0) continue; if (!gb2.ContainsKey(j)) gb2[j] = new List<double>(); gb2[j].Add(ys[i]); }
          var pico = gb2.Where(x => x.Value.Count >= 25).Select(x => Tuple.Create(Med(x.Value), x.Key)).OrderByDescending(x => x.Item1).FirstOrDefault();
          if (pico != null) L(" [" + tr2.Item1 + "] pico aparente do eixo " + (e == 0 ? "dianteiro" : "traseiro") + ": " + F(pico.Item1, 3) + " entre " + F(bord[pico.Item2], 1) + " e " + F(bord[pico.Item2 + 1], 1) + " graus"); }
        if (xs.Count > 200) L(Tab(" [" + tr2.Item1 + "] eixo " + (e == 0 ? "DIANTEIRO" : "TRASEIRO") + ": deriva (graus) -> mu", bord, xs, ys, 25, 1, 3)); }
    try { Pneus(trechos, v, vl, r, dr, aLat, aLon, load, sa, sr, steer, steerMax, massa, ffr, Lwb, R, c2, spA, del, w); } catch (Exception ex) { L("ERRO nos pneus: " + ex.GetType().Name + ": " + ex.Message + " @ " + ex.StackTrace.Split('\n').FirstOrDefault()); }
    // --- suspensão ---
    L("\n== SUSPENSAO (cargas e cursos filtrados a ~3 Hz; curso positivo = como o jogo grava) ==");
    var lf = new double[4][]; var sf = new double[4][]; for (int i = 0; i < 4; i++) { lf[i] = Media(load[i], 0.15); sf[i] = Media(susp[i], 0.15); }
    for (int i = 0; i < 4; i++) { var l = new List<double>(); for (int k = 0; k < N; k += 3) l.Add(susp[i][k]); L("  " + RD[i] + ": curso p0.5 " + F(Pct(l, 0.5) * 1000, 1) + " mm  p50 " + F(Pct(l, 50) * 1000, 1) + "  p99.5 " + F(Pct(l, 99.5) * 1000, 1) + "  max " + F(Pct(l, 100) * 1000, 1) + "  parado " + F(cursoEst[i] * 1000, 1)); }
    var kh = new double[2]; var kb2 = new double[2]; var bh = new double[2]; var kw4 = new double[4]; var bw4 = new double[4];
    Func<int, bool> reto = k => v[k] > 3 && Math.Abs(aLat[k]) < 0.5 && Math.Abs(steer[k]) < 0.05 * Math.Max(steerMax, 1e-3);
    for (int i = 0; i < 4; i++) { var X = new List<double[]>(); var Y = new List<double>(); for (int k = 0; k < N; k += 2) if (reto(k) && load[i][k] > 300) { X.Add(new[] { sf[i][k], 1 }); Y.Add(lf[i][k]); }
      if (Y.Count < 200) continue; var b = MQ(X, Y); if (b == null) continue; kw4[i] = b[0]; bw4[i] = b[1];
      res["rigidez da roda " + RD[i] + " (N/m)"] = F(b[0], 0);
      L("  " + RD[i] + ": rigidez da roda em linha reta " + F(b[0], 0) + " N/m (carga = k*curso + " + F(b[1], 0) + " N; n " + Y.Count + ")"); }
    for (int e = 0; e < 2; e++) { int a = 2 * e, b2i = 2 * e + 1; kh[e] = 0.5 * (kw4[a] + kw4[b2i]); bh[e] = 0.5 * (bw4[a] + bw4[b2i]);
      var X = new List<double[]>(); var Y = new List<double>(); var xh = new List<double>(); var fh = new List<double>();
      for (int k = 0; k < N; k += 2) { if (v[k] < 3 || load[a][k] < 300 || load[b2i][k] < 300) continue; X.Add(new[] { 0.5 * (sf[a][k] - sf[b2i][k]), 1 }); Y.Add(0.5 * (lf[a][k] - lf[b2i][k]));
        if (reto(k)) { xh.Add(0.5 * (sf[a][k] + sf[b2i][k])); fh.Add(0.5 * (lf[a][k] + lf[b2i][k])); } }
      if (Y.Count < 200) continue; var c = MQ(X, Y); if (c == null) continue; kb2[e] = (c[0] - kh[e]) / 2;
      res["rolagem " + (e == 0 ? "dianteira" : "traseira") + " por roda (N/m)"] = F(c[0], 0);
      L("  eixo " + (e == 0 ? "dianteiro" : "traseiro") + ": rigidez em rolagem " + F(c[0], 0) + " N/m por roda (inclui a transferencia geometrica) -> barra equivalente ~ " + F(kb2[e], 0) + " N/m na roda");
      if (xh.Count > 200) { double lo = Pct(xh, 1), hi = Pct(xh, 99.5); var bb = new List<double>(); for (double x = Math.Floor(lo * 200) / 200; x <= hi + 0.005; x += 0.005) bb.Add(x);
        if (bb.Count > 2) L(Tab("   linha reta: curso medio do eixo (m) -> carga media por roda (N):", bb.ToArray(), xh, fh, 20, 3, 0)); } }
    // amortecimento
    L("  Amortecimento (sobra de carga depois de tirar mola e barra, pela velocidade do curso; positivo = comprimindo):");
    var bv = new[] { -1.5, -1, -0.6, -0.4, -0.25, -0.15, -0.1, -0.05, -0.02, 0, 0.02, 0.05, 0.1, 0.15, 0.25, 0.4, 0.6, 1, 1.5 };
    for (int e = 0; e < 2; e++) { var xs = new List<double>(); var ys = new List<double>(); for (int s = 0; s < 2; s++) { int i = 2 * e + s, o = 2 * e + 1 - s; var vx = Deriv(Media(susp[i], 0.004), 0.006);
        for (int k = 0; k < N; k += 2) { if (v[k] < 3 || load[i][k] < 300) continue; double res = load[i][k] - (kw4[i] * susp[i][k] + bw4[i] + kb2[e] * (susp[i][k] - susp[o][k])); xs.Add(vx[k]); ys.Add(res); } }
      if (xs.Count > 200) L(Tab("   eixo " + (e == 0 ? "dianteiro" : "traseiro") + ": velocidade (m/s) -> forca (N)", bv, xs, ys, 30, 2, 0)); }
    // --- outros ---
    L("\n== OUTROS ==");
    { var bb = Col(141); var l = new List<double>(); for (int k = 0; k < N; k += 50) l.Add(bb[k]); L("  brakeBias p50 " + F(Med(l), 3) + " (min " + F(Pct(l, 0), 3) + ", max " + F(Pct(l, 100), 3) + ")"); }
    { var pr = Col(22); var l = new List<double>(); for (int k = 0; k < N; k += 20) l.Add(pr[k]); L("  pressao FL (unidade do jogo) inicio " + F(pr[0], 2) + "  p50 " + F(Med(l), 2) + "  p95 " + F(Pct(l, 95), 2)); }
    for (int j = 0; j < 3; j++) { int s0 = new[] { 148, 152, 156 }[j]; string nm = new[] { "mz", "fx", "fy" }[j]; var x = Col(s0); if (Std(x) < 1e-6) continue;
      var l = new List<double>(); for (int k = 0; k < N; k += 7) if (load[0][k] > 300) l.Add(x[k] / load[0][k]);
      L("  " + nm + "[FL]: corr com carga " + F(Corr(x, load[0], k => true), 3) + ", com slipAngle " + F(Corr(x, sa[0], k => v[k] > 5), 3) + ", com slipRatio " + F(Corr(x, sr[0], k => v[k] > 5), 3) + "; razao valor/carga p50 " + F(Med(l), 3)); }
    { var ws = Col(14); var c1 = Corr(ws, sr[0], k => v[k] > 5); var c2b = Corr(ws, sa[0], k => v[k] > 5); L("  wheelSlip[FL]: corr com slipRatio " + F(c1, 3) + ", com slipAngle " + F(c2b, 3)); }
    { var l = new List<double>(); var vb = new double[] { 0, 20, 40, 60, 80, 100, 130, 160, 200, 260 }; var xs = new List<double>(); var ys = new List<double>(); for (int k = 0; k < N; k += 2) { xs.Add(v[k] * 3.6); ys.Add(Math.Abs(steer[k])); }
      L(Tab("  |steerAngle| p50 por velocidade (km/h) (mostra se a entrada e reduzida com a velocidade; veja p75):", vb, xs, ys, 50, 0, 3)); }
  }
  // ---------- pneus: ajuste do modelo de pneu do simulador às forças medidas ----------
  static double Suave(double e0, double e1, double x) { double t = Math.Max(0, Math.Min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); }
  static double Cq(double queda) { return 2 - (2 / Math.PI) * Math.Asin(Math.Max(0.05, Math.Min(0.999, queda))); }
  const double FZ0 = 3000;
  static List<double[]> OutroLat, OutroLon; static List<double> V2Lon; // V2Lon: v^2 por amostra do ajuste longitudinal (corrige o arrasto do ar junto) // escorregamento normalizado na outra direcao, por amostra e roda (escorregamento combinado)
  static double Comb(double C, double B, double rho, List<double[]> outro, int i, int w) { double o = outro != null ? outro[i][w] : 0; if (o == 0) return Math.Sin(C * Math.Atan(B * rho)); double rc = Math.Sqrt(rho * rho + o * o); return rc > 1e-9 ? Math.Sin(C * Math.Atan(B * rc)) * rho / rc : 0; }
  // amostra: alvo y; rodas: pares (tan da deriva com sinal, carga)
  static double[] AjLat(List<double> y, List<double[]> rd, out double r2) {
    int n = y.Count; int st = Math.Max(1, n / 5000); var idx = new List<int>(); for (int i = 0; i < n; i += st) idx.Add(i);
    double[] best = null; double bsse = double.MaxValue;
    Func<double, double, double, List<int>, double[]> aval = (ap, qd, kc, ids) => {
      double C = Cq(qd), B = Math.Tan(Math.PI / (2 * C)), tp = Math.Tan(ap * Math.PI / 180);
      double s11 = 0, s12 = 0, s22 = 0, s1y = 0, s2y = 0, syy = 0;
      foreach (int i in ids) { double f1 = 0, f2 = 0; var q = rd[i]; for (int j = 0; j + 2 < q.Length; j += 3) { double ta = q[j], fz = q[j + 1], wg = q[j + 2]; double sg = Math.Sign(ta), rho = Math.Abs(ta) / tp;
          double fc = Math.Max(0.55, Math.Min(1.3, 1 - kc * (fz - FZ0) / FZ0)); f1 += wg * sg * fc * fz * Comb(C, B, rho, OutroLat, i, j / 3); f2 += wg * sg * fz * Suave(1, 2, rho); }
        double yy = y[i]; s11 += f1 * f1; s12 += f1 * f2; s22 += f2 * f2; s1y += f1 * yy; s2y += f2 * yy; syy += yy * yy; }
      double det = s11 * s22 - s12 * s12; double mu, ar;
      if (Math.Abs(det) > 1e-9 * s11 * s22 && s22 > 0) { mu = (s1y * s22 - s2y * s12) / det; ar = (s11 * s2y - s12 * s1y) / det; } else { mu = s1y / Math.Max(s11, 1e-12); ar = 0; }
      if (ar < 0) { ar = 0; mu = s1y / Math.Max(s11, 1e-12); } if (ar > 0.5) { ar = 0.5; mu = (s1y - 0.5 * s12) / Math.Max(s11, 1e-12); }
      double sse = syy - 2 * mu * s1y - 2 * ar * s2y + mu * mu * s11 + 2 * mu * ar * s12 + ar * ar * s22;
      return new[] { mu, ap, qd, kc, ar, sse, syy }; };
    for (double ap = 2; ap <= 30.01; ap += 0.5) for (double qd = 0.5; qd <= 1.001; qd += 0.05) for (double kc = 0; kc <= 0.401; kc += 0.05) { var rr = aval(ap, qd, kc, idx); if (rr[5] < bsse) { bsse = rr[5]; best = rr; } }
    double ap0 = best[1], qd0 = best[2], kc0 = best[3]; var todos = Enumerable.Range(0, n).ToList(); var idx2 = n > 20000 ? todos.Where((x, i) => i % (n / 20000 + 1) == 0).ToList() : todos; bsse = double.MaxValue;
    for (double ap = Math.Max(1, ap0 - 0.5); ap <= ap0 + 0.501; ap += 0.1) for (double qd = Math.Max(0.3, qd0 - 0.05); qd <= Math.Min(0.999, qd0 + 0.05) + 1e-9; qd += 0.01) for (double kc = Math.Max(0, kc0 - 0.05); kc <= kc0 + 0.0501; kc += 0.01) { var rr = aval(ap, qd, kc, idx2); if (rr[5] < bsse) { bsse = rr[5]; best = rr; } }
    r2 = 1 - best[5] / Math.Max(best[6], 1e-9); return best; }
  static double[] AjLong(List<double> y, List<double[]> rd, out double r2) {
    int n = y.Count; double[] best = null; double bsse = double.MaxValue;
    Func<double, double, double, int, double[]> aval = (kp, qd, kc, st) => { double C = Cq(qd), B = Math.Tan(Math.PI / (2 * C)); double s11 = 0, s12 = 0, s22 = 0, s1y = 0, s2y = 0, syy = 0;
      for (int i = 0; i < n; i += st) { double f1 = 0; var q = rd[i]; for (int j = 0; j + 1 < q.Length; j += 2) { double kk = q[j], fz = q[j + 1]; double fc = Math.Max(0.55, Math.Min(1.3, 1 - kc * (fz - FZ0) / FZ0)); f1 += Math.Sign(kk) * fc * fz * Comb(C, B, Math.Abs(kk) / kp, OutroLon, i, j / 2); }
        double f2 = V2Lon != null ? -V2Lon[i] : 0; s11 += f1 * f1; s12 += f1 * f2; s22 += f2 * f2; s1y += f1 * y[i]; s2y += f2 * y[i]; syy += y[i] * y[i]; }
      double mu, d = 0, det = s11 * s22 - s12 * s12; if (s22 > 0 && Math.Abs(det) > 1e-9 * s11 * s22) { mu = (s1y * s22 - s2y * s12) / det; d = (s11 * s2y - s12 * s1y) / det; if (Math.Abs(d) > 0.3) { d = Math.Sign(d) * 0.3; mu = (s1y - d * s12) / Math.Max(s11, 1e-12); } } else mu = s1y / Math.Max(s11, 1e-12);
      double sse = syy - 2 * mu * s1y - 2 * d * s2y + mu * mu * s11 + 2 * mu * d * s12 + d * d * s22; return new[] { mu, kp, qd, kc, sse, syy, d }; };
    int st1 = Math.Max(1, n / 4000);
    for (double kp = 0.02; kp <= 0.501; kp += 0.01) for (double qd = 0.4; qd <= 1.001; qd += 0.05) for (double kc = 0; kc <= 0.401; kc += 0.1) { var r = aval(kp, qd, kc, st1); if (r[4] < bsse) { bsse = r[4]; best = r; } }
    double kp0 = best[1], qd0 = best[2], kc0 = best[3]; int st2 = Math.Max(1, n / 15000); bsse = double.MaxValue;
    for (double kp = Math.Max(0.01, kp0 - 0.01); kp <= kp0 + 0.0101; kp += 0.0025) for (double qd = Math.Max(0.3, qd0 - 0.05); qd <= Math.Min(0.999, qd0 + 0.05) + 1e-9; qd += 0.01) for (double kc = Math.Max(0, kc0 - 0.1); kc <= kc0 + 0.1001; kc += 0.025) { var r = aval(kp, qd, kc, st2); if (r[4] < bsse) { bsse = r[4]; best = r; } }
    r2 = 1 - best[4] / Math.Max(best[5], 1e-9); return best; }
  // lateral com queda e sensibilidade fixas: ajusta o angulo do pico, mu e arado
  static double[] AjLat2(List<double> y, List<double[]> rd, double qd, double kc, out double r2) {
    int n = y.Count; int st = Math.Max(1, n / 20000); double C = Cq(qd), B = Math.Tan(Math.PI / (2 * C)); double[] best = null; double bsse = double.MaxValue;
    for (double ap = 2; ap <= 35.01; ap += 0.25) { double tp = Math.Tan(ap * Math.PI / 180); double s11 = 0, s12 = 0, s22 = 0, s1y = 0, s2y = 0, syy = 0;
      for (int i = 0; i < n; i += st) { double f1 = 0, f2 = 0; var q = rd[i]; for (int j = 0; j + 2 < q.Length; j += 3) { double sg = Math.Sign(q[j]), rho = Math.Abs(q[j]) / tp, fz = q[j + 1], wg = q[j + 2]; double fc = Math.Max(0.55, Math.Min(1.3, 1 - kc * (fz - FZ0) / FZ0)); f1 += wg * sg * fc * fz * Comb(C, B, rho, OutroLat, i, j / 3); f2 += wg * sg * fz * Suave(1, 2, rho); }
        double yy = y[i]; s11 += f1 * f1; s12 += f1 * f2; s22 += f2 * f2; s1y += f1 * yy; s2y += f2 * yy; syy += yy * yy; }
      double det = s11 * s22 - s12 * s12; double mu, ar; if (s22 > 0 && Math.Abs(det) > 1e-9 * s11 * s22) { mu = (s1y * s22 - s2y * s12) / det; ar = (s11 * s2y - s12 * s1y) / det; } else { mu = s1y / Math.Max(s11, 1e-12); ar = 0; }
      if (ar < 0) { ar = 0; mu = s1y / Math.Max(s11, 1e-12); } if (ar > 0.5) { ar = 0.5; mu = (s1y - 0.5 * s12) / Math.Max(s11, 1e-12); }
      double sse = syy - 2 * mu * s1y - 2 * ar * s2y + mu * mu * s11 + 2 * mu * ar * s12 + ar * ar * s22; if (sse < bsse) { bsse = sse; best = new[] { mu, ap, qd, kc, ar, sse, syy }; } }
    r2 = 1 - best[5] / Math.Max(best[6], 1e-9); return best; }
  static void Pneus(List<Tuple<string, double, double>> trechos, double[] v, double[] vl, double[] r, double[] dr, double[] aLat, double[] aLon, double[][] load, double[][] sa0, double[][] sr0, double[] steer, double steerMax, double massa, double ffr, double Lwb, double R, double c2, double[] spitch, double[] del, double[][] w) {
    L("\n== PNEUS: MODELO AJUSTADO AS FORCAS MEDIDAS (mesmo modelo do simulador; mu na carga de " + FZ0 + " N) ==");
    if (Std(load[0]) < 1e-3) { L("  sem cargas por roda: nao da para ajustar"); return; }
    bool saViva = Std(sa0[0]) > 1e-5, srViva = Std(sr0[0]) > 1e-5;
    var ta = new double[4][]; var kk = new double[4][];
    { var l = new List<double>(); for (int k = 0; k < N; k += 5) l.Add(Math.Abs(sa0[0][k])); double esc = Pct(l, 99) < 1.6 ? 1 : Math.PI / 180;
      var l2 = new List<double>(); for (int k = 0; k < N; k += 5) l2.Add(Math.Abs(sr0[0][k])); double escK = Pct(l2, 99) > 5 ? 0.01 : 1;
      L("  unidades: slipAngle " + (esc == 1 ? "rad" : "graus") + ", slipRatio " + (escK == 1 ? "razao" : "porcento"));
      for (int i = 0; i < 4; i++) { ta[i] = new double[N]; kk[i] = new double[N];
        double cs = Corr(sa0[i], aLat, k => v[k] > 8); double sgA = double.IsNaN(cs) || cs >= 0 ? 1 : -1;
        var km = new double[N]; for (int k = 0; k < N; k++) km[k] = sr0[i][k]; double ck = Corr(km, aLon, k => v[k] > 5 && Math.Abs(steer[k]) < 0.03 * Math.Max(steerMax, 1e-3)); double sgK = double.IsNaN(ck) || ck >= 0 ? 1 : -1;
        for (int k = 0; k < N; k++) { double a = sgA * sa0[i][k] * esc; ta[i][k] = Math.Tan(Math.Max(-1.5, Math.Min(1.5, a))); kk[i][k] = sgK * sr0[i][k] * escK; } } }
    if (!saViva) L("  slipAngle constante: sem ajuste lateral por roda");
    var resumo = new List<string>();
    foreach (var tr2 in trechos) {
      Func<int, bool> noTrecho = k => TrechoDe[k] == (int)tr2.Item2;
      // 1) frear/acelerar em linha reta: escorregamento do pico, queda e sensibilidade a carga
      double[] lon = null; double r2x = double.NaN; List<double> yLon = null; List<double[]> rdLon = null; var taLon = new List<double[]>(); var v2l = new List<double>();
      if (srViva) { var y = new List<double>(); var rd = new List<double[]>();
        for (int k = 0; k < N; k++) { if (!noTrecho(k) || v[k] < 4 || Math.Abs(aLat[k]) > 1 || Math.Abs(steer[k]) > 0.05 * Math.Max(steerMax, 1e-3)) continue; if (!Firme[k]) continue;
          if (saViva && Enumerable.Range(0, 4).Any(i => Math.Abs(ta[i][k]) > 0.035)) continue; if (Enumerable.Range(0, 4).All(i => Math.Abs(kk[i][k]) < 0.005)) continue; double Fx = massa * aLon[k] + c2 * v[k] * v[k] + spitch[k];
          y.Add(Fx); rd.Add(new[] { kk[0][k], load[0][k], kk[1][k], load[1][k], kk[2][k], load[2][k], kk[3][k], load[3][k] }); taLon.Add(new[] { ta[0][k], ta[1][k], ta[2][k], ta[3][k] }); v2l.Add(v[k] * v[k]); }
        if (y.Count >= 800) { OutroLon = null; V2Lon = v2l; lon = AjLong(y, rd, out r2x); V2Lon = null; yLon = y; rdLon = rd;
          if (Environment.GetEnvironmentVariable("RALI_DEPURAR") == "1") { var cx = Col(78); var ks = new List<int>(); for (int k = 0; k < N; k++) { if (!noTrecho(k) || v[k] < 4 || Math.Abs(aLat[k]) > 1 || Math.Abs(steer[k]) > 0.05 * Math.Max(steerMax, 1e-3)) continue; if (!Firme[k]) continue; if (saViva && Enumerable.Range(0, 4).Any(i => Math.Abs(ta[i][k]) > 0.035)) continue; if (Enumerable.Range(0, 4).All(i => Math.Abs(kk[i][k]) < 0.005)) continue; ks.Add(k); }
            double sgx = Corr(cx, aLon, q => v[q] > 5) >= 0 ? 1 : -1; var yx = ks.Select(k => massa * sgx * cx[k]).ToList(); double d1 = 0, d2 = 0; var bx = new List<double>(); var by = new List<double>(); for (int i = 0; i < ks.Count; i++) { d1 += y[i] - yx[i]; d2 += (y[i] - yx[i]) * (y[i] - yx[i]); bx.Add(yx[i] / (massa * GR)); by.Add((y[i] - yx[i]) / (massa * GR)); }
            L("   DEPURAR lon: medido - verdade: media " + F(d1 / ks.Count, 0) + " N, rms " + F(Math.Sqrt(d2 / ks.Count), 0) + " N"); double r2v; V2Lon = v2l; var lv2 = AjLong(yx, rd, out r2v); V2Lon = null; L("   DEPURAR lon: ajuste com a forca verdadeira: mu " + F(lv2[0], 3) + " pico " + F(lv2[1], 3) + " queda " + F(lv2[2], 2) + " sens " + F(lv2[3], 3));
            L(Tab("   DEPURAR lon: (medido - verdade)/peso pela forca verdadeira/peso:", new[] { -1.2, -0.8, -0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6, 0.8 }, bx, by, 30, 1, 4)); }
        }
        else L(" [" + tr2.Item1 + "] FREAR/ACELERAR: poucas amostras em linha reta (" + y.Count + ")"); }
      Action dizLon = () => { if (lon != null) L(" [" + tr2.Item1 + "] FREAR/ACELERAR: mu " + F(lon[0], 3) + "  pico em escorregamento " + F(lon[1], 3) + "  queda " + F(lon[2], 2) + "  sensibilidade a carga " + F(lon[3], 3) + "  (R2 " + F(r2x, 3) + ", n " + yLon.Count + (saViva ? "; deriva no escorregamento combinado" : "") + "; arrasto do ar ajustado junto: " + F(c2 + lon[6], 3) + " * v^2, CdA ~ " + F(2 * (c2 + lon[6]) / 1.2, 2) + " m2)"); };
      // 2) lateral em curva sem frear/acelerar, com a mesma queda e sensibilidade; o escorregamento longitudinal entra combinado
      double[] lat = null; double r2l = double.NaN; int nl = 0;
      if (saViva) { var y = new List<double>(); var rd = new List<double[]>(); var vv = new List<double>(); var eixo = new List<int>(); var kf = new List<double[]>(); var ka = new List<double[]>();
        for (int k = 0; k < N; k++) { if (!noTrecho(k) || v[k] < 8 || Math.Abs(aLon[k]) > 1.5) continue; if (!Firme[k]) continue;
          if (srViva && Enumerable.Range(0, 4).Any(i => Math.Abs(kk[i][k]) > 0.03)) continue; if (Enumerable.Range(0, 4).All(i => Math.Abs(ta[i][k]) < 0.009)) continue;
          double cd = del != null ? Math.Cos(del[k]) : 1;
          y.Add(massa * aLat[k]); rd.Add(new[] { ta[0][k], load[0][k], cd, ta[1][k], load[1][k], cd, ta[2][k], load[2][k], 1, ta[3][k], load[3][k], 1 }); vv.Add(v[k]); eixo.Add(0);
          kf.Add(new[] { srViva ? kk[0][k] : 0, srViva ? kk[1][k] : 0, del != null ? Math.Sin(del[k]) : 0 }); ka.Add(new[] { srViva ? kk[0][k] : 0, srViva ? kk[1][k] : 0, srViva ? kk[2][k] : 0, srViva ? kk[3][k] : 0 }); }
        nl = y.Count;
        if (nl >= 1000) { double qd = 0.85, kc = 0.15; var y0 = y.ToList(); double somaOff = 0;
          for (int passo = 0; passo < 2; passo++) {
            if (lon != null) { qd = lon[2]; kc = lon[3]; var kpq = lon[1]; OutroLat = ka.Select(q => q.Select(x => x / kpq).ToArray()).ToList(); } else OutroLat = null;
            for (int i = 0; i < nl; i++) y[i] = y0[i];
            lat = AjLat2(y, rd, qd, kc, out r2l);
            if (lon != null && del != null && srViva) { double Cx = Cq(lon[2]), Bx = Math.Tan(Math.PI / (2 * Cx));
              for (int it = 0; it < 3; it++) { double tp0 = Math.Tan(lat[1] * Math.PI / 180); somaOff = 0;
                for (int i = 0; i < nl; i++) { double off = 0; for (int j = 0; j < 2; j++) { double nx = kf[i][j] / lon[1], ny = rd[i][3 * j] / tp0, rho = Math.Sqrt(nx * nx + ny * ny), g = rho > 1e-6 ? Math.Sin(Cx * Math.Atan(Bx * rho)) / rho : Cx * Bx, fz = rd[i][3 * j + 1], fc = Math.Max(0.55, Math.Min(1.3, 1 - lon[3] * (fz - FZ0) / FZ0)); off += lon[0] * fc * fz * g * nx * kf[i][2]; }
                  y[i] = y0[i] - off; somaOff += Math.Abs(off); }
                lat = AjLat2(y, rd, qd, kc, out r2l); } }
            if (passo == 0 && lon != null && yLon != null) { double tpl = Math.Tan(lat[1] * Math.PI / 180); OutroLon = taLon.Select(q => q.Select(x => x / tpl).ToArray()).ToList(); V2Lon = v2l; lon = AjLong(yLon, rdLon, out r2x); V2Lon = null; OutroLon = null; }
            else break; }
          dizLon();
          if (somaOff > 0) L("   (descontada a parte da forca de tracao/freio das dianteiras que, com a roda estercada, empurra para o lado: media " + F(somaOff / nl, 0) + " N)");
          if (Environment.GetEnvironmentVariable("RALI_DEPURAR") == "1") { var cv = Col(64); var cvN = Col(65); var col = Col(70);
            var ks = new List<int>(); for (int k = 0; k < N; k++) { if (!noTrecho(k) || v[k] < 8 || Math.Abs(aLon[k]) > 1.5) continue; if (!Firme[k]) continue; if (srViva && Enumerable.Range(0, 4).Any(i => Math.Abs(kk[i][k]) > 0.03)) continue; if (Enumerable.Range(0, 4).All(i => Math.Abs(ta[i][k]) < 0.009)) continue; ks.Add(k); }
            double sgv = Corr(cv, aLat, q => v[q] > 8) >= 0 ? 1 : -1; var yv = ks.Select(k => massa * sgv * cv[k]).ToList(); var yvN = ks.Select(k => massa * sgv * cvN[k]).ToList();
            double d1 = 0, d2 = 0, d3 = 0; int nc = 0; for (int i = 0; i < Math.Min(ks.Count, y.Count); i++) { d1 += y[i] - yv[i]; d2 += (y[i] - yv[i]) * (y[i] - yv[i]); d3 += yvN[i] - yv[i]; if (col[ks[i]] > 0) nc++; }
            L("   DEPURAR: n " + ks.Count + "/" + y.Count + "  medido - verdade: media " + F(d1 / ks.Count, 0) + " N, rms " + F(Math.Sqrt(d2 / ks.Count), 0) + " N;  normal inclinada: media " + F(d3 / ks.Count, 0) + " N; carroceria no chao em " + nc + " amostras");
            double r2v; var latv = AjLat2(yv, rd, qd, kc, out r2v); L("   DEPURAR: ajuste com a forca verdadeira: mu " + F(latv[0], 3) + " pico " + F(latv[1], 2) + " arado " + F(latv[4], 3) + " (R2 " + F(r2v, 4) + ")");
            var es3 = new List<double>(); var dd3 = new List<double>(); double tp3 = Math.Tan(lat[1] * Math.PI / 180); for (int i = 0; i < Math.Min(ks.Count, y.Count); i++) { double rm = 0; for (int j = 0; j < 4; j++) rm = Math.Max(rm, Math.Abs(rd[i][3 * j]) / tp3); es3.Add(rm); dd3.Add((y[i] - yv[i]) / Math.Max(1000, Math.Abs(yv[i]))); }
            L(Tab("   DEPURAR: (medido - verdade)/verdade pelo escorregamento normalizado maximo:", new[] { 0.0, 0.5, 1, 1.5, 2, 3, 5, 10 }, es3, dd3, 30, 1, 3)); }
          L(" [" + tr2.Item1 + "] LATERAL: mu " + F(lat[0], 3) + "  pico em " + F(lat[1], 2) + " graus  arado " + F(lat[4], 3) + "  (queda " + F(qd, 2) + " e sensibilidade " + F(kc, 3) + " do longitudinal; forca lateral total do carro; R2 " + F(r2l, 3) + ", n " + nl + ")");
          if (lon != null) L("   fator longitudinal (mu frear/acelerar / mu lateral): " + F(lon[0] / lat[0], 3));
          double[] livre; double r2f; livre = AjLat(y, rd, out r2f); L("   ajuste lateral livre (para comparar): mu " + F(livre[0], 3) + "  pico " + F(livre[1], 1) + "  queda " + F(livre[2], 2) + "  sensibilidade " + F(livre[3], 2) + "  arado " + F(livre[4], 3) + "  (R2 " + F(r2f, 3) + ")");
          double C = Cq(lat[2]), B = Math.Tan(Math.PI / (2 * C)), tp = Math.Tan(lat[1] * Math.PI / 180);
          Func<int, double[]> feat = i => { double f1 = 0, f2 = 0, rm = 0; var q = rd[i]; for (int j = 0; j + 2 < q.Length; j += 3) { double sg = Math.Sign(q[j]), rho = Math.Abs(q[j]) / tp, fc = Math.Max(0.55, Math.Min(1.3, 1 - lat[3] * (q[j + 1] - FZ0) / FZ0)); f1 += q[j + 2] * sg * fc * q[j + 1] * Comb(C, B, rho, OutroLat, i, j / 3); f2 += q[j + 2] * sg * q[j + 1] * Suave(1, 2, rho); rm = Math.Max(rm, rho); } return new[] { f1, f2, rm }; };
          var fs = Enumerable.Range(0, nl).Select(feat).ToList();
          var txt = new StringBuilder("   mu por velocidade (forma fixa):"); var faixas = new[] { 8.0, 15, 22, 30, 40, 70 };
          for (int f = 0; f + 1 < faixas.Length; f++) { double s11 = 0, s1y = 0; int c = 0; for (int i = 0; i < nl; i++) { if (vv[i] < faixas[f] || vv[i] >= faixas[f + 1] || fs[i][2] < 0.3) continue; s11 += fs[i][0] * fs[i][0]; s1y += fs[i][0] * (y[i] - lat[4] * fs[i][1]); c++; }
            if (c >= 200) txt.Append("  " + F(faixas[f] * 3.6, 0) + "-" + F(faixas[f + 1] * 3.6, 0) + " km/h: " + F(s1y / s11, 3) + " (n " + c + ")"); }
          L(txt.ToString());
          var es2 = new List<double>(); var ms2 = new List<double>(); for (int i = 0; i < nl; i++) { double pred = lat[0] * fs[i][0] + lat[4] * fs[i][1]; if (Math.Abs(pred) > 200) { es2.Add(fs[i][2]); ms2.Add(y[i] / pred); } }
          L(Tab("   conferencia: medido/modelo pelo escorregamento normalizado (1 = pico):", new[] { 0.0, 0.25, 0.5, 0.75, 1.0, 1.25, 1.5, 2, 3, 5, 10 }, es2, ms2, 30, 2, 3)); }
        else { dizLon(); L(" [" + tr2.Item1 + "] LATERAL: poucas amostras em curva sem acelerar/frear (" + nl + ")"); } }
      else dizLon();
      OutroLat = null;
      // 3) combinado
      if (lat != null && lon != null) { double C = Cq(lat[2]), B = Math.Tan(Math.PI / (2 * C)), tp = Math.Tan(lat[1] * Math.PI / 180); var xs = new List<double>(); var ys = new List<double>(); var ysl = new List<double>();
        for (int k = 0; k < N; k++) { if (!noTrecho(k) || v[k] < 8 || Math.Abs(dr[k]) > 0.5 || !Firme[k]) continue; double rm = 0, kmax = 0, amax = 0, FX = 0, FY = 0;
          for (int i = 0; i < 4; i++) { double nx = kk[i][k] / lon[1], ny = ta[i][k] / tp; double rho = Math.Sqrt(nx * nx + ny * ny); double g = rho > 1e-6 ? Math.Sin(C * Math.Atan(B * rho)) / rho : C * B;
            double fc = Math.Max(0.55, Math.Min(1.3, 1 - lat[3] * (load[i][k] - FZ0) / FZ0)); double fxw = lon[0] * fc * load[i][k] * g * nx, fyw = lat[0] * fc * load[i][k] * g * ny + Math.Sign(ny) * lat[4] * load[i][k] * Suave(1, 2, Math.Abs(ny)); double dd = i < 2 && del != null ? del[k] : 0; FX += fxw * Math.Cos(dd) - fyw * Math.Sin(dd); FY += fyw * Math.Cos(dd) + fxw * Math.Sin(dd);
            rm += rho / 4; kmax = Math.Max(kmax, Math.Abs(nx)); amax = Math.Max(amax, Math.Abs(ny)); }
          if (kmax < 0.5 || amax < 0.5) continue; double FXm = massa * aLon[k] + c2 * v[k] * v[k] + spitch[k], FYm = massa * aLat[k]; double Fp = Math.Sqrt(FX * FX + FY * FY); if (Fp < 500) continue;
          xs.Add(rm); ys.Add(Math.Sqrt(FXm * FXm + FYm * FYm) / Fp); ysl.Add(Math.Abs(FY) > 300 ? FYm / FY : double.NaN); }
        if (xs.Count >= 200) { L(Tab("   curva + freio/acelerador juntos: forca total medida/modelo pelo escorregamento combinado medio:", new[] { 0.0, 0.5, 1, 1.5, 2, 3, 5, 10 }, xs, ys, 30, 1, 3));
          var xs2 = new List<double>(); var ys2 = new List<double>(); for (int i = 0; i < xs.Count; i++) if (!double.IsNaN(ysl[i])) { xs2.Add(xs[i]); ys2.Add(ysl[i]); } L(Tab("   so a parte lateral, medida/modelo:", new[] { 0.0, 0.5, 1, 1.5, 2, 3, 5, 10 }, xs2, ys2, 30, 1, 3)); }
        else L("   poucas amostras com curva e freio/acelerador juntos (" + xs.Count + ")"); }
      if (lat != null) resumo.Add(tr2.Item1 + ": mu " + F(lat[0], 3) + ", pico " + F(lat[1], 2) + " graus, queda " + F(lat[2], 2) + ", sensibilidade " + F(lat[3], 3) + ", arado " + F(lat[4], 3) + (lon != null ? ", pico_long " + F(lon[1], 3) + ", fator_long " + F(lon[0] / lat[0], 3) : ""));
      else if (lon != null) resumo.Add(tr2.Item1 + ": frear/acelerar mu " + F(lon[0], 3) + ", pico_long " + F(lon[1], 3) + ", queda " + F(lon[2], 2)); }
    foreach (var x in resumo) res["pneu " + x.Split(':')[0]] = x.Substring(x.IndexOf(':') + 2);
    // atraso do pneu (relaxação): o slip do jogo segue o cinemático com atraso em distância?
    if (saViva) { double b = Lwb * ffr; var tk = new double[N]; for (int k = 0; k < N; k++) tk[k] = (vl[k] - b * r[k]) / Math.Max(v[k], 1);
      var trp = new double[N]; for (int k = 0; k < N; k++) trp[k] = 0.5 * (ta[2][k] + ta[3][k]); double c = Corr(tk, trp, k => v[k] > 8); if (c < 0) for (int k = 0; k < N; k++) tk[k] = -tk[k];
      L("  Atraso lateral (traseiras): corr deriva cinematica x do jogo " + F(Math.Abs(c), 3) + "  " + Relax(tk, trp, v)); }
    if (srViva) { var tk = new double[N]; var trp = new double[N]; for (int k = 0; k < N; k++) { double vx = Math.Max(v[k], 1); tk[k] = 0.5 * ((w[2][k] + w[3][k]) * R - 2 * v[k]) / vx; trp[k] = 0.5 * (kk[2][k] + kk[3][k]); }
      double c = Corr(tk, trp, k => v[k] > 8); L("  Atraso longitudinal (traseiras): corr escorregamento cinematico x do jogo " + F(c, 3) + "  " + Relax(tk, trp, v)); }
    // momento auto-alinhante
    { var mz = new double[2][]; mz[0] = Col(148); mz[1] = Col(149); if (Std(mz[0]) > 1e-4 && saViva) { var xs = new List<double>(); var ys = new List<double>();
        for (int k = 0; k < N; k += 2) { if (v[k] < 8) continue; for (int i = 0; i < 2; i++) { if (load[i][k] < 300) continue; double a = Math.Atan(ta[i][k]) * 180 / Math.PI; double m = mz[i][k] / load[i][k]; if (a < 0) { a = -a; m = -m; } xs.Add(a); ys.Add(m); } }
        L(Tab("  mz/carga das dianteiras (m) pela deriva (graus), sinal relativo a deriva:", new[] { 0.0, 1, 2, 3, 4, 5, 6, 8, 10, 12, 15, 20, 30 }, xs, ys, 30, 0, 4)); } }
  }
  static string Relax(double[] kin, double[] jogo, double[] v) {
    double melhor = double.MaxValue, sBest = 0, rms0 = double.NaN; var f = new double[N];
    var grade = new List<double> { 0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.35, 0.4, 0.45, 0.5, 0.55, 0.6, 0.7, 0.8, 0.9, 1.0, 1.2, 1.5, 2.0, 3.0 };
    foreach (double sig in grade) {
      for (int k = 0; k < N; k++) { if (k == 0 || seg[k] != seg[k - 1] || sig == 0) { f[k] = kin[k]; continue; } double ds = Math.Abs(v[k]) * (Tm[k] - Tm[k - 1]); double a = Math.Min(1, ds / sig); f[k] = f[k - 1] + (kin[k] - f[k - 1]) * a; }
      double ss = 0; long n = 0; for (int k = 0; k < N; k++) { if (v[k] < 8 || Math.Abs(kin[k]) > 1) continue; double d = f[k] - jogo[k]; ss += d * d; n++; } double rms = Math.Sqrt(ss / Math.Max(n, 1));
      if (sig == 0) rms0 = rms; if (rms < melhor) { melhor = rms; sBest = sig; } }
    return "-> atraso que melhor explica: " + F(sBest, 2) + " m de rolagem (erro " + F(melhor, 4) + "; sem atraso " + F(rms0, 4) + ")"; }
  static List<Tuple<string, double, double>> Trechos(List<Est> est) {
    // um trecho por nome de especial (varias passadas na mesma especial se juntam); Item2 = indice do trecho
    var r = new List<Tuple<string, double, double>>(); TrechoDe = new int[N];
    if (est.Count == 0) { r.Add(Tuple.Create("tudo", 0.0, 0.0)); return r; }
    var nomes = new List<string>(); var idx = new int[est.Count];
    for (int i = 0; i < est.Count; i++) { string nm = string.IsNullOrWhiteSpace(est[i].pista) ? "especial?" : est[i].pista; int j = nomes.IndexOf(nm); if (j < 0) { nomes.Add(nm); j = nomes.Count - 1; } idx[i] = j; }
    var ord = Enumerable.Range(0, est.Count).OrderBy(i => est[i].t).ToArray(); int e = 0;
    for (int k = 0; k < N; k++) { while (e + 1 < ord.Length && est[ord[e + 1]].t <= Tm[k]) e++; TrechoDe[k] = idx[ord[e]]; }
    for (int j = 0; j < nomes.Count; j++) r.Add(Tuple.Create(nomes[j], (double)j, 0.0));
    return r; }
  static double[] Esterco(double[] steer, double steerMax, double[][] load, ref double dirMax) {
    var ch = new double[12][]; var cn = new double[12][]; for (int j = 0; j < 12; j++) { ch[j] = Col(129 + j); cn[j] = Col(117 + j); }
    if (Std(ch[0]) < 1e-5 && Std(ch[2]) < 1e-5) { L("  tyreContactHeading constante: sem medida do angulo das rodas"); return null; }
    var d = new double[2][]; for (int i = 0; i < 2; i++) d[i] = new double[N];
    for (int k = 0; k < N; k++) { double rx = ch[6][k] + ch[9][k], ry = ch[7][k] + ch[10][k], rz = ch[8][k] + ch[11][k];
      for (int i = 0; i < 2; i++) { double hx = ch[3 * i][k], hy = ch[3 * i + 1][k], hz = ch[3 * i + 2][k]; double nx = cn[3 * i][k], ny = cn[3 * i + 1][k], nz = cn[3 * i + 2][k]; if (nx == 0 && ny == 0 && nz == 0) ny = 1;
        double cx = ry * hz - rz * hy, cy = rz * hx - rx * hz, cz = rx * hy - ry * hx; double s = cx * nx + cy * ny + cz * nz; double c = rx * hx + ry * hy + rz * hz; d[i][k] = Math.Atan2(s, c); } }
    double cr = Corr(d[0], steer, k => true); if (cr < 0) for (int i = 0; i < 2; i++) for (int k = 0; k < N; k++) d[i][k] = -d[i][k];
    L("\n== DIRECAO (angulo das rodas dianteiras pela direcao do contato, em relacao as traseiras) ==");
    var bs = new List<double>(); for (double x = -1.0; x <= 1.0001; x += 0.1) bs.Add(Math.Round(x, 1) * Math.Max(steerMax, 1e-3));
    var xs = new List<double>(); var y0 = new List<double>(); var y1 = new List<double>(); for (int k = 0; k < N; k += 2) { xs.Add(steer[k]); y0.Add(d[0][k] * 180 / Math.PI); y1.Add(d[1][k] * 180 / Math.PI); }
    L(Tab("  steerAngle -> roda FL (graus):", bs.ToArray(), xs, y0, 15, 2, 2)); L(Tab("  steerAngle -> roda FR (graus):", bs.ToArray(), xs, y1, 15, 2, 2));
    var lk = new List<double>(); for (int k = 0; k < N; k++) if (Math.Abs(steer[k]) >= 0.98 * steerMax) lk.Add(0.5 * (Math.Abs(d[0][k]) + Math.Abs(d[1][k])) * 180 / Math.PI);
    dirMax = Med(lk); res["angulo das rodas no batente (graus)"] = F(dirMax, 2); L("  angulo medio das rodas no batente (|steer| >= 98% do max): " + F(dirMax, 2) + " graus (n " + lk.Count + ")");
    var mm = new double[N]; for (int k = 0; k < N; k++) mm[k] = 0.5 * (d[0][k] + d[1][k]); return mm; }
  static double Moda(List<double> l) { var h = new Dictionary<int, int>(); foreach (var x in l) { if (x <= 0) continue; int b = (int)Math.Round(Math.Log(x) / 0.004); h[b] = (h.ContainsKey(b) ? h[b] : 0) + 1; }
    int best = h.OrderByDescending(x => x.Value + (h.ContainsKey(x.Key - 1) ? h[x.Key - 1] : 0) + (h.ContainsKey(x.Key + 1) ? h[x.Key + 1] : 0)).First().Key; return Math.Exp(best * 0.004); }
  static double[] MQse(List<double[]> X, List<double> Y, out double[] se) {
    int m = X[0].Length, n = Y.Count; var A = new double[m, m]; var bv = new double[m]; se = null;
    for (int i = 0; i < n; i++) { var x = X[i]; for (int a = 0; a < m; a++) { bv[a] += x[a] * Y[i]; for (int c = 0; c < m; c++) A[a, c] += x[a] * x[c]; } }
    var inv = new double[m, m]; for (int a = 0; a < m; a++) inv[a, a] = 1;
    for (int c = 0; c < m; c++) { int p = c; for (int a = c + 1; a < m; a++) if (Math.Abs(A[a, c]) > Math.Abs(A[p, c])) p = a; if (Math.Abs(A[p, c]) < 1e-12) return null;
      for (int j = 0; j < m; j++) { double t = A[c, j]; A[c, j] = A[p, j]; A[p, j] = t; t = inv[c, j]; inv[c, j] = inv[p, j]; inv[p, j] = t; }
      double d = A[c, c]; for (int j = 0; j < m; j++) { A[c, j] /= d; inv[c, j] /= d; }
      for (int a = 0; a < m; a++) if (a != c) { double f = A[a, c]; if (f == 0) continue; for (int j = 0; j < m; j++) { A[a, j] -= f * A[c, j]; inv[a, j] -= f * inv[c, j]; } } }
    var b = new double[m]; for (int a = 0; a < m; a++) for (int c = 0; c < m; c++) b[a] += inv[a, c] * bv[c];
    double rss = 0; for (int i = 0; i < n; i++) { double q = 0; for (int a = 0; a < m; a++) q += b[a] * X[i][a]; rss += (Y[i] - q) * (Y[i] - q); }
    double s2 = rss / Math.Max(1, n - m); se = new double[m]; for (int a = 0; a < m; a++) se[a] = Math.Sqrt(Math.Max(0, s2 * inv[a, a])); return b; }
  static double[] MQ(List<double[]> X, List<double> Y) { int m = X[0].Length; var A = new double[m, m + 1];
    for (int i = 0; i < X.Count; i++) { var x = X[i]; for (int a = 0; a < m; a++) { if (x[a] == 0) continue; for (int b = 0; b < m; b++) A[a, b] += x[a] * x[b]; A[a, m] += x[a] * Y[i]; } }
    for (int a = 0; a < m; a++) A[a, a] += 1e-9 * (1 + Math.Abs(A[a, a]));
    for (int c = 0; c < m; c++) { int p = c; for (int i = c + 1; i < m; i++) if (Math.Abs(A[i, c]) > Math.Abs(A[p, c])) p = i; if (Math.Abs(A[p, c]) < 1e-15) return null;
      for (int j = 0; j <= m; j++) { var t = A[c, j]; A[c, j] = A[p, j]; A[p, j] = t; }
      for (int i = 0; i < m; i++) { if (i == c) continue; double f = A[i, c] / A[c, c]; if (f == 0) continue; for (int j = c; j <= m; j++) A[i, j] -= f * A[c, j]; } }
    var r = new double[m]; for (int a = 0; a < m; a++) r[a] = A[a, m] / A[a, a]; return r; }
}}
'@
if (-not $Arquivos -and -not $Pasta) { $doc = [Environment]::GetFolderPath('MyDocuments'); if (-not $doc) { $doc = $HOME }; $Pasta = Join-Path $doc 'rali-telemetria' }
if ($Arquivos) { $Arquivos = @($Arquivos | ForEach-Object { $_ -split ',' } | Where-Object { $_ }) }
if (-not $Arquivos) { $Arquivos = @(Get-ChildItem -Path $Pasta -Filter 'acr_*.bin.gz' | Sort-Object Name | ForEach-Object FullName) }
if (-not $Arquivos -or $Arquivos.Count -eq 0) { throw "Nenhuma gravacao acr_*.bin.gz em $Pasta" }
$texto = [RaliAnalise.A]::Rodar([string[]]$Arquivos)
if (-not $Saida) { $Saida = Join-Path (Split-Path -Parent $Arquivos[0]) ('analise_' + (Get-Date -Format 'yyyyMMdd_HHmmss') + '.txt') }
Set-Content -Path $Saida -Value $texto -Encoding UTF8
Write-Output $texto
Write-Output "Relatorio salvo em $Saida"
