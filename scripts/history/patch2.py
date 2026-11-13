import re, pathlib
D = pathlib.Path('.')
s = (D/'gc27.html').read_text()
def rep(old, new):
    global s
    assert old in s, 'missing: '+old[:60]
    s = s.replace(old, new, 1)

# naphthalene: drop the left HO substituent (it collided with the title)
rep('<path d="M-38.1,-22 L-64,-37 L-90,-22 M114.3,22 L140,37"/>', '<path d="M114.3,22 L140,37"/>')
s = re.sub(r'\n\s*<text x="-96" y="-16"[^\n]*>HO</text>', '', s)

# remove old footer art
s = re.sub(r'  <svg class="chem chem--foot".*?</svg>\n', '', s, flags=re.S)
s = s.replace('.chem--foot{inset:0 0 0 auto;width:62%}\n', '').replace('  .chem--foot{display:none}\n', '')

# footer frieze
F = 'font-family="Source Serif 4, Georgia, serif" fill="currentColor" stroke="none"'
frieze = '''  <div class="wrap">
    <svg class="frieze" viewBox="0 0 1200 120" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <use href="#c-atom"    transform="translate(70,60) scale(.62)"/>
      <use href="#c-drop"    transform="translate(205,66) scale(.62)"/>
      <use href="#c-naph"    transform="translate(345,60) scale(.62)"/>
      <use href="#c-flask"   transform="translate(515,60) scale(.62)"/>
      <use href="#c-cycle"   transform="translate(640,60) scale(.66)"/>
      <use href="#c-leaf"    transform="translate(755,60) rotate(24) scale(.5)"/>
      <use href="#c-chain"   transform="translate(830,72) scale(.62)"/>
      <use href="#c-turbine" transform="translate(1010,34) scale(.52)"/>
      <use href="#c-benzene" transform="translate(1130,60) scale(.62)"/>
    </svg>
'''
rep('<footer class="foot" id="contact">\n  <div class="wrap">\n', '<footer class="foot" id="contact">\n' + frieze)
rep('/* ---------- entrance ---------- */',
    '.frieze{display:block;width:100%;height:112px;color:var(--g300);opacity:.55;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round;margin-bottom:clamp(36px,5vw,64px);border-bottom:1px solid rgba(255,255,255,.18);padding-bottom:12px}\n.formula{font-family:"Source Serif 4","Source Serif Pro",Georgia,serif;font-style:italic;letter-spacing:.04em}\n\n/* ---------- entrance ---------- */')
rep('<span>gc27.hacettepe.edu.tr</span>', '<span class="formula">6CO₂ + 6H₂O → C₆H₁₂O₆ + 6O₂</span>\n      <span>gc27.hacettepe.edu.tr</span>')

# header button padding, flask position, mobile art opacity
rep('.nav a.btn--red{color:#fff}', '.nav a.btn--red{color:#fff}\n.nav a.btn{padding:11px 18px}')
rep('translate(1030,590) scale(1.5)', 'translate(1030,560) scale(1.5)')
rep('  .reg__rows div{flex-direction:column;gap:2px}', '  .chem{opacity:.7}\n  .formula{display:none}\n  .reg__rows div{flex-direction:column;gap:2px}')
(D/'gc27.html').write_text(s); print('ok')
