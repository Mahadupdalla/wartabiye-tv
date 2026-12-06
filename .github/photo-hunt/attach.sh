#!/bin/bash
# one attach per waiting story; a refused or failed photo leaves the story waiting
A() { id="2026-12-06-$1"; f=$(ls data/news/$id*.json 2>/dev/null | head -1); [ -z "$f" ] && { echo "NOFILE $1"; return; }
  id=$(basename "$f" .json); shift
  python3 tools/image_system.py attach "$id" "$@" --by photo-hunt && echo "ATTACHED $id" || echo "FAILED $id"; sleep 6; }
A napoli-0-1-lecce "File:Scott Mctominay Napoli.jpg" --alt "Scott McTominay oo u ciyaaraya Napoli, sawir hore" --alt-en "Scott McTominay playing for Napoli, file photo" --person "Scott McTominay"
A agnes-ngetich "File:Agnes Jebet Ngetich (KEN) 2023.jpg" --alt "Agnes Ngetich, sawir hore (2023)" --alt-en "Agnes Ngetich, file photo (2023)" --person "Agnes Ngetich"
A atalanta-liiska-lazio "File:Odilon Kossounou Cote D'Ivoire v Ecuador 14 June 2026-57.jpg" --alt "Odilon Kossounou oo u ciyaaraya xulka Ivory Coast, sawir hore" --alt-en "Odilon Kossounou playing for Ivory Coast, file photo" --person "Odilon Kossounou"
A axmed-madoobe "File:Ahmed Mohamed Islam - 2021 (51208021174).jpg" --alt "Madaxweynaha Jubbaland Axmed Madoobe, sawir hore (2021)" --alt-en "Jubaland President Ahmed Madobe, file photo (2021)" --person "Ahmed Mohamed Islam"
A az-1-2-psv "File:Sven Mijnans.jpg" --alt "Sven Mijnans oo u ciyaaraya AZ, sawir hore (2024)" --alt-en "Sven Mijnans playing for AZ, file photo (2024)" --person "Sven Mijnans"
A baydhabo-dagaal "File:Abdiaziz Hassan Mohamed - 2021 (51206542907).jpg" --alt "Cabdicasiis Laftagareen, madaxweynihii hore ee Koonfur Galbeed, sawir hore (2021)" --alt-en "Abdiaziz Laftagareen, former South West president, file photo (2021)" --person "Abdiaziz Hassan Mohamed"
A baydhabo-koonfur "File:Baidoa Somalia.jpg" --alt "Magaalada Baydhabo, sawir hore" --alt-en "The city of Baidoa, file photo" --place "Baidoa"
A benavidez "File:David Benavidez 2024.png" --alt "David Benavidez, sawir hore (2024)" --alt-en "David Benavidez, file photo (2024)" --person "David Benavidez"
A canada-3-1 "File:Casey Stoney Canada v Argentina Mar 7 2026-28.jpg" --alt "Casey Stoney, tababaraha xulka haweenka Canada, sawir hore" --alt-en "Canada women's coach Casey Stoney, file photo" --person "Casey Stoney"
A formula-1-abu-dhabi "File:Yas Marina Circuit, Abu Dhabi.jpg" --alt "Garoonka tartanka Yas Marina ee Abu Dhabi, sawir hore" --alt-en "Yas Marina Circuit in Abu Dhabi, file photo" --place "Yas Marina Circuit"
A georgia-34-17 "File:Steve Sarkisian 2024 (cropped).jpg" --alt "Steve Sarkisian, tababaraha Texas, sawir hore" --alt-en "Texas coach Steve Sarkisian, file photo" --person "Steve Sarkisian"
A klaebo-115 "File:Johannes Høsflot Klæbo 0736.jpg" --alt "Johannes Høsflot Klæbo, sawir hore (2025)" --alt-en "Johannes Høsflot Klæbo, file photo (2025)" --person "Johannes Klaebo"
A le-pen-meloni "File:Marine Le Pen 2025 (cropped).jpg" --alt "Marine Le Pen, sawir hore (2025)" --alt-en "Marine Le Pen, file photo (2025)" --person "Marine Le Pen"
A lubnaan-aoun "File:Marco Rubio meets Lebanese President Joseph Aoun in New York City, New York, September 22, 2025.jpg" --alt "Madaxweynaha Lubnaan Joseph Aoun oo New York kula kulmay Marco Rubio, sawir hore (2025)" --alt-en "Lebanese President Joseph Aoun meets Marco Rubio in New York, file photo (2025)" --person "Joseph Aoun"
A mareykanka-3-1-mexico "File:Emma Hayes USWNT vs Italy Nov 28 2025-045.jpg" --alt "Emma Hayes, tababaraha xulka haweenka Mareykanka, sawir hore" --alt-en "USA women's coach Emma Hayes, file photo" --person "Emma Hayes"
A monaco-2-1-angers "File:Abline asse fcn 2425.png" --alt "Matthis Abline, sawir hore (2025)" --alt-en "Matthis Abline, file photo (2025)" --person "Matthis Abline"
A niemann-australian "File:Niemann 2017 LAAC Final Round.jpg" --alt "Joaquin Niemann, sawir hore (2017)" --alt-en "Joaquin Niemann, file photo (2017)" --person "Joaquin Niemann"
A rennes-taageerayaasha "File:Le Roazhon Park de jour en 2021.jpg" --alt "Garoonka Roazhon Park ee kooxda Rennes, sawir hore" --alt-en "Rennes' Roazhon Park stadium, file photo" --place "Roazhon Park"
A salaad-jaamac "File:Salah Jama in 2022.jpg" --alt "Ra'iisul wasaare ku-xigeenka Soomaaliya Salaad Jaamac, sawir hore (2022)" --alt-en "Somalia's Deputy PM Salah Jama, file photo (2022)" --person "Salah Jama"
A turkiga-ots "File:COP31 - Ömer Bolat 01.jpg" --alt "Wasiirka Ganacsiga Turkiga Ömer Bolat, sawir hore" --alt-en "Turkish Trade Minister Ömer Bolat, file photo" --person "Omer Bolat"
