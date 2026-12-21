# Gera a versão compacta (só ASCII, sem comentários de linha inteira nem o bloco de depuração) e as partes para envio.
# Uso: python3 compactar.py [entrada.ps1] [prefixo das partes]   (padrão: rali-analisar.ps1 e parte)
import hashlib, sys, unicodedata
entrada = sys.argv[1] if len(sys.argv) > 1 else 'rali-analisar.ps1'
prefixo = sys.argv[2] if len(sys.argv) > 2 else 'parte'
src = open(entrada, encoding='utf-8').read().split('\n')
out = []; pular = False; dentro_cs = False
for l in src:
    if "RALI_DEPURAR" in l: pular = True
    if pular:
        if 'DEPURAR: (medido - verdade)' in l or 'DEPURAR lon: (medido - verdade)' in l: pular = False
        continue
    t = l.strip()
    if t.startswith("Add-Type"): dentro_cs = True
    if t == "'@": dentro_cs = False
    if not t: continue
    if t.startswith('//'): continue
    if t.startswith('#') and not dentro_cs: continue
    t = unicodedata.normalize('NFKD', t).encode('ascii', 'ignore').decode('ascii')
    out.append(t.rstrip())
txt = '\n'.join(out) + '\n'
open(entrada.replace('.ps1', '.min.ps1'), 'w', encoding='ascii', newline='\n').write(txt)
h = hashlib.sha256(txt.encode('ascii')).hexdigest()
print('linhas', len(out), 'bytes', len(txt), 'sha256', h)
# partes de até ~26 KB, em fronteira de linha
partes = []; cur = []; tam = 0
for l in out:
    if tam + len(l) + 1 > 27500 and cur:
        partes.append(cur); cur = []; tam = 0
    cur.append(l); tam += len(l) + 1
if cur: partes.append(cur)
for i, p in enumerate(partes, 1):
    t = '\n'.join(p) + '\n'
    open(f'{prefixo}{i}.txt', 'w', encoding='ascii', newline='\n').write(t)
    print(f'{prefixo}{i}: linhas {len(p)} bytes {len(t)} sha256 {hashlib.sha256(t.encode()).hexdigest()}')
