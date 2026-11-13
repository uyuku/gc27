import re, pathlib

D = pathlib.Path('/tmp/claude-0/-home-claude/1abe08c5-c6db-5b8d-a9bb-b3b5dddaeb32/scratchpad')
src = (D / 'gc27.html').read_text()
b64 = (D / 'logo.b64').read_text().strip()

def rep(old, new, count=1):
    global src
    assert old in src, 'missing: ' + old[:70]
    src = src.replace(old, new) if count == 0 else src.replace(old, new, count)

# ---------- 1. academic serif ----------
rep('family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,600;0,9..144,700;1,9..144,400',
    'family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;0,8..60,700;1,8..60,400;1,8..60,600')
SERIF = '"Source Serif 4","Source Serif Pro",Georgia,"Times New Roman",serif'
src, n = re.subn(r'"Fraunces",Georgia(?:,"Times New Roman")?,serif', lambda m: SERIF, src)
assert n >= 10, n
rep('font-size:clamp(2.6rem,7.2vw,6.6rem);line-height:.98;letter-spacing:-.025em',
    'font-size:clamp(2.5rem,6.6vw,6.1rem);line-height:1;letter-spacing:-.02em')

# ---------- 2. logo (embedded once, used as CSS background) ----------
rep('  --hh:76px;\n}', '  --hh:76px;\n  --logo:url("data:image/png;base64,' + b64 + '");\n}')
rep('<span class="brand__uni">Hacettepe<br>University</span>',
    '<span class="brand__logo" role="img" aria-label="Hacettepe University"></span>')
rep('.brand__sep{', '.brand__logo{display:block;height:44px;aspect-ratio:666/195;background:var(--logo) center/contain no-repeat}\n.brand__sep{')
rep('  .brand__uni{font-size:.78rem}', '  .brand__logo{height:34px}')

# ---------- 3. chemistry line art ----------
rep("'#2B7A4B',.75);", "'#2B7A4B',.4);")
rep("'#2B7A4B',.55);", "'#2B7A4B',.3);")
rep("'#A3DBAB',.35);", "'#A3DBAB',.2);")

css = """
/* ---------- chemistry line art ---------- */
.chem{position:absolute;inset:0;z-index:-1;width:100%;height:100%;color:var(--g300);fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round;pointer-events:none}
.chem--foot{inset:0 0 0 auto;width:62%}
.foot{position:relative;overflow:hidden;isolation:isolate}
.logo-plate{display:inline-block;background:var(--white);padding:12px 18px;margin-bottom:30px}
.logo-plate .brand__logo{height:40px}
"""
rep('/* ---------- entrance ---------- */', css + '\n/* ---------- entrance ---------- */')
rep('  .foot__grid{grid-template-columns:1fr}\n', '  .foot__grid{grid-template-columns:1fr}\n  .chem--foot{display:none}\n')

F = 'font-family="Source Serif 4, Georgia, serif" fill="currentColor" stroke="none"'
defs = f"""
<svg width="0" height="0" style="position:absolute" aria-hidden="true" focusable="false">
  <defs>
    <g id="c-benzene"><path d="M0,-44 L38.1,-22 L38.1,22 L0,44 L-38.1,22 L-38.1,-22Z"/><path d="M0,-30 L26,-15 M26,15 L0,30 M-26,15 L-26,-15"/></g>
    <g id="c-naph">
      <use href="#c-benzene"/><use href="#c-benzene" x="76.2"/>
      <path d="M-38.1,-22 L-64,-37 L-90,-22 M114.3,22 L140,37"/>
      <text x="-96" y="-16" text-anchor="end" font-size="16" font-style="italic" {F}>HO</text>
      <text x="146" y="48" font-size="16" font-style="italic" {F}>OH</text>
    </g>
    <g id="c-chain">
      <path d="M0,0 L40,-24 L80,0 L120,-24 L160,0 M40,-24 L40,-72 M120,-24 L120,-72 M80,0 L80,44"/>
      <circle cx="0" cy="0" r="5" fill="#0E2A1D"/><circle cx="40" cy="-24" r="5" fill="#0E2A1D"/><circle cx="80" cy="0" r="5" fill="#0E2A1D"/>
      <circle cx="120" cy="-24" r="5" fill="#0E2A1D"/><circle cx="160" cy="0" r="5" fill="#0E2A1D"/>
      <circle cx="40" cy="-72" r="10" fill="#0E2A1D"/><circle cx="120" cy="-72" r="10" fill="#0E2A1D"/><circle cx="80" cy="44" r="10" fill="#0E2A1D"/>
      <text x="40" y="-67.5" text-anchor="middle" font-size="12" {F}>O</text>
      <text x="120" y="-67.5" text-anchor="middle" font-size="12" {F}>O</text>
      <text x="80" y="48.5" text-anchor="middle" font-size="12" {F}>H</text>
    </g>
    <g id="c-flask">
      <path d="M-14,-70 V-22 L-52,40 Q-60,54 -44,54 H44 Q60,54 52,40 L14,-22 V-70 M-20,-70 H20"/>
      <path d="M-40,24 Q-20,16 0,24 T40,24"/>
      <path d="M0,46 C-15,40 -13,24 0,17 C13,24 15,40 0,46Z M0,46 V22"/>
      <circle cx="6" cy="-10" r="4"/><circle cx="-4" cy="-34" r="3"/><circle cx="7" cy="-54" r="2.5"/>
    </g>
    <g id="c-cycle">
      <path d="M8,-45.3 A46,46 0 0 1 43.2,15.7 M35.2,29.6 A46,46 0 0 1 -35.2,29.6 M-43.2,15.7 A46,46 0 0 1 -8,-45.3"/>
      <path d="M52.2,8.4 L43.2,15.7 L41,4.2 M-33.4,41.2 L-35.2,29.6 L-24.2,33.4 M-18.9,-49.5 L-8,-45.3 L-16.8,-37.7"/>
      <path d="M0,14 C-12,8 -10,-8 0,-16 C10,-8 12,8 0,14Z M0,14 V-10"/>
    </g>
    <g id="c-leaf"><path d="M0,64 C-44,44 -48,-22 0,-64 C48,-22 44,44 0,64Z M0,64 V-50 M0,28 L-22,10 M0,6 L22,-12 M0,-16 L-16,-30 M0,40 L22,24"/></g>
    <g id="c-atom">
      <ellipse rx="54" ry="19"/><ellipse rx="54" ry="19" transform="rotate(60)"/><ellipse rx="54" ry="19" transform="rotate(120)"/>
      <circle r="5" fill="currentColor"/>
      <circle cx="54" cy="0" r="3.5" fill="currentColor"/>
      <g transform="rotate(60)"><circle cx="-9.4" cy="18.7" r="3.5" fill="currentColor"/></g>
      <g transform="rotate(120)"><circle cx="-50.7" cy="-6.5" r="3.5" fill="currentColor"/></g>
    </g>
    <g id="c-drop">
      <path d="M0,-44 C22,-14 30,-2 30,14 A30,30 0 0 1 -30,14 C-30,-2 -22,-14 0,-44Z"/>
      <text x="0" y="20" text-anchor="middle" font-size="15" font-style="italic" {F}>H₂O</text>
    </g>
    <g id="c-turbine"><path d="M0,0 V96 M-14,96 H14 M0,0 L0,-52 M0,0 L45,26 M0,0 L-45,26"/><circle r="4.5"/></g>
  </defs>
</svg>
"""
rep('<body>\n', '<body>\n' + defs, 1)

hero_chem = """  <svg class="chem" viewBox="0 0 1200 800" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
    <use href="#c-atom"   transform="translate(1105,105)"            opacity=".5"/>
    <use href="#c-drop"   transform="translate(1152,226) scale(.8)"  opacity=".45"/>
    <use href="#c-naph"   transform="translate(1000,335) scale(1.05)" opacity=".42"/>
    <use href="#c-leaf"   transform="translate(1150,452) rotate(24) scale(.72)" opacity=".4"/>
    <use href="#c-flask"  transform="translate(1030,590) scale(1.5)" opacity=".45"/>
    <use href="#c-cycle"  transform="translate(790,605) scale(1.25)" opacity=".42"/>
    <use href="#c-chain"  transform="translate(655,62)"              opacity=".32"/>
  </svg>
"""
rep('  <svg class="topo" id="topo" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>\n',
    '  <svg class="topo" id="topo" viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg>\n' + hero_chem)

foot_chem = f"""  <svg class="chem chem--foot" viewBox="0 0 800 420" preserveAspectRatio="xMaxYMax slice" aria-hidden="true">
    <use href="#c-atom"    transform="translate(470,120)"              opacity=".32"/>
    <use href="#c-turbine" transform="translate(735,95) scale(.9)"     opacity=".32"/>
    <use href="#c-naph"    transform="translate(585,295) scale(1.3)"   opacity=".32"/>
    <text x="790" y="402" text-anchor="end" font-size="15" font-style="italic" letter-spacing=".06em" {F} opacity=".5">6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</text>
  </svg>
"""
rep('<footer class="foot" id="contact">\n', '<footer class="foot" id="contact">\n' + foot_chem)
rep("""      <div>
        <h3>Contact</h3>""", """      <div>
        <div class="logo-plate"><span class="brand__logo" role="img" aria-label="Hacettepe University"></span></div>
        <h3>Contact</h3>""")

(D / 'gc27.html').write_text(src)
print('ok', len(src))
