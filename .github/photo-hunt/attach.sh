#!/bin/bash
A() { f=$(ls data/news/2026-12-0?-$1*.json 2>/dev/null | head -1); [ -z "$f" ] && { echo "NOFILE $1"; return; }
  id=$(basename "$f" .json); shift
  python3 tools/image_system.py attach "$id" "$@" --by photo-hunt && echo "ATTACHED $id" || echo "FAILED $id"; sleep 6; }
A napoli-0-1-lecce "File:Scott Mctominay Napoli.jpg" --alt "Scott McTominay oo u ciyaaraya Napoli, sawir hore" --alt-en "Scott McTominay playing for Napoli, file photo" --person "Scott McTominay"
A axmed-madoobe "File:AMISOM hands over new police station and other key projects to boost policing in Jubaland State.jpg" --alt "Madaxweynaha Jubbaland Axmed Madoobe, sawir hore (2021)" --alt-en "Jubaland President Ahmed Madobe, file photo (2021)" --person "Ahmed Mohamed Islam"
A monaco-2-1-angers "File:Abline asse fcn 2425.png" --alt "Matthis Abline, sawir hore (2025)" --alt-en "Matthis Abline, file photo (2025)" --person "Abline"
A niemann-australian "File:Niemann 2017 LAAC Final Round.jpg" --alt "Joaquin Niemann, sawir hore (2017)" --alt-en "Joaquin Niemann, file photo (2017)" --person "Niemann"
A nigeria-plateau "File:Jos city Plateau State.jpg" --alt "Magaalada Jos, caasimadda gobolka Plateau ee Nigeria, sawir hore" --alt-en "Jos, capital of Nigeria's Plateau state, file photo" --place "Jos" --place "Plateau"
A irgc-shan-markab "File:Strait of Hormuz (MODIS 2020-12-04).jpg" --alt "Marinka Hormuz oo dayax-gacmeed laga sawiray, sawir hore" --alt-en "The Strait of Hormuz seen by satellite, file photo" --place "Strait of Hormuz"
A hannover-3-3-hertha "File:HDI Arena, WM Stadion 2006.jpg" --alt "Garoonka kooxda Hannover 96, sawir hore" --alt-en "Hannover 96's stadium, file photo" --place "Hannover"
A xasan-sheekh-doha-forum "File:John Kerry shakes hands with Hassan Sheikh Mohamud.jpg" --alt "Madaxweyne Xasan Sheekh Maxamuud, sawir hore" --alt-en "President Hassan Sheikh Mohamud, file photo" --person "Hassan Sheikh Mohamud"
A salaad-jaamac "File:The launch of Somali Population and Housing census document.jpg" --alt "Ra'iisul wasaare ku-xigeenka Soomaaliya Salaad Jaamac oo hadlaya, sawir hore (2023)" --alt-en "Somalia's Deputy PM Salah Jama speaking, file photo (2023)" --person "Salah Ahmed Jama"
