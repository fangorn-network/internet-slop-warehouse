# Copy the Cartagena sources into parts/cartagena for publishing: cartagena-town bundled with building-wfc (one
# module), the other modules, kit + tiles, and the page with the published PARTS header.   python3 projects/cartagena/sync-parts.py
import re, shutil
src = 'projects/cartagena/'; dst = 'parts/cartagena/'
bw = open(src + 'src/building-wfc.js').read(); town = open(src + 'src/cartagena-town.js').read()
bw_body = bw.split('\n', 1)[1]; bw_body = bw_body[:bw_body.index('/** attach(')]
bw_body = re.sub(r'^export (function|const) ', r'\1 ', bw_body, flags=re.M)
town_body = town.split('\n', 1)[1].replace("import { row, facade } from './building-wfc.js'\n", "")
names = re.findall(r'^export function (\w+)', town_body, flags=re.M)
town_body = re.sub(r'^export function ', 'function ', town_body, flags=re.M)
open(dst + 'cartagena-town.js', 'w').write("// SPDX-License-Identifier: CC0-1.0\n// cartagena-town bundled with building-wfc (single module for the warehouse). Inject worldgen.\n\n// ../cartagena/src/building-wfc.js" + bw_body + "\n// ../cartagena/src/cartagena-town.js" + town_body + "\nexport { " + ", ".join(sorted(names)) + " }\n")
for f in ['building-wfc.js', 'house-wfc.js', 'interior-view.js', 'furnish-wfc.js', 'furniture-mats.js', 'roof-wfc.js', 'paper-map.js']: shutil.copy(src + 'src/' + f, dst + f)
for f in ['cartagena-kit.glb', 'cartagena-kit-lo.glb', 'cartagena-street.glb', 'cartagena-furniture.glb', 'cartagena-tiles.json']: shutil.copy(src + 'out/' + f, dst + f)
shutil.copy(src + 'index.html', dst + 'ciudad-amurallada.html')   # index.html is publish-ready itself (const PARTS = {/*PARTS*/} + DEV fallbacks)
print('synced', names)
