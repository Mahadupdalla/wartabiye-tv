#!/bin/bash
A() { id="$1"; shift; [ -f "data/news/$id.json" ] || { echo "NOFILE $id"; return; }
  python3 tools/image_system.py attach "$id" "$@" --by photo-hunt && echo "ATTACHED $id" || echo "FAILED $id"; sleep 6; }
A 2026-12-06-axmed-madoobe-garoowe-puntland-jubbaland-wada-tashi "File:AMISOM hands over new police station and other key projects to boost policing in Jubaland State.jpg" --alt "Madaxweynaha Jubbaland Axmed Madoobe, sawir hore (2021)" --alt-en "Jubaland President Ahmed Madobe, file photo (2021)" --person "Ahmed Mohamed Islam"
A 2026-12-06-nigeria-plateau-barkin-ladi-weerarro-62-qof-dhimasho "File:Jos 3.jpg" --alt "Magaalada Jos, caasimadda gobolka Plateau ee Nigeria, sawir hore" --alt-en "Jos, capital of Nigeria's Plateau state, file photo" --place "Jos"
A 2026-12-06-irgc-shan-markab-saliid-hormuz-dab-qabsaday "File:STS004-37-716 - Strait of Hormuz.jpg" --alt "Marinka Hormuz oo hawada sare laga sawiray, sawir hore" --alt-en "The Strait of Hormuz seen from space, file photo" --place "Strait of Hormuz"
A 2026-12-06-hannover-3-3-hertha-goolhaye-weinkauf-gool-daqiiqadii-95 "File:Flags at Hannover 96 Stadium.jpg" --alt "Calammada taageerayaasha Hannover 96 ee garoonkooda, sawir hore" --alt-en "Hannover 96 flags at the club's stadium, file photo" --org "Hannover 96"
