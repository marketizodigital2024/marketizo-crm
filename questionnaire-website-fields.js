(function(root){
'use strict';
const fields={
  "Naziv firme za sajt": {
    "example": "Studio Aurora",
    "type": "text",
    "links": false
  },
  "Ime i prezime": {
    "example": "Ana Petrović",
    "type": "text",
    "links": false
  },
  "Mejl za komunikaciju": {
    "example": "office@primer.at",
    "type": "text",
    "links": false
  },
  "Telefon / WhatsApp": {
    "example": "+43 660 123 4567",
    "type": "text",
    "links": false
  },
  "Adresa firme (ulica i broj, mesto, poštanski broj, država)": {
    "example": "Primerstraße 12, 1100 Wien, Austrija",
    "type": "text",
    "links": false
  },
  "Postojeći sajt ili Instagram/Facebook profili sa linkovima": {
    "example": "https://example.com; https://instagram.com/primer",
    "type": "text",
    "links": true
  },
  "Opišite čime se bavite, kao da objašnjavate komšiji": {
    "example": "Čistimo stanove i poslovne prostore u Beču. Radimo jednokratno i redovno održavanje.",
    "type": "text",
    "links": false
  },
  "Usluge po važnosti (nabrojte od najvažnije ka najmanje važnoj, jedna usluga u jednom redu)": {
    "example": "1. Čišćenje kancelarija\n2. Čišćenje stanova\n3. Pranje prozora",
    "type": "text",
    "links": false
  },
  "Najprofitabilnija usluga za fokus": {
    "example": "Redovno čišćenje kancelarija",
    "type": "text",
    "links": false
  },
  "Da li cene treba da budu vidljive na sajtu? (Da, sve cene / Da, samo „od“ cene / Ne, bez cena / Nisam siguran, savetujte me)": {
    "example": "Želim da budu vidljive samo početne cene.",
    "type": "single",
    "options": [
      "Da, sve cene",
      "Da, samo „od“ cene",
      "Ne, bez cena",
      "Nisam siguran, savetujte me"
    ],
    "links": false
  },
  "Unesite cene ili pošaljite cenovnik (možete navesti link)": {
    "example": "Čišćenje stanova od 25 €/sat; cenovnik: https://example.com/cene",
    "type": "text",
    "links": true
  },
  "Pol vašeg tipičnog klijenta (Uglavnom žene / Uglavnom muškarci / Podjednako)": {
    "example": "Naše usluge podjednako koriste žene i muškarci.",
    "type": "single",
    "options": [
      "Uglavnom žene",
      "Uglavnom muškarci",
      "Podjednako"
    ],
    "links": false
  },
  "Godine vašeg tipičnog klijenta": {
    "example": "Najčešće 30–55 godina",
    "type": "text",
    "links": false
  },
  "Gde vaši klijenti žive": {
    "example": "Beč i okolina, uglavnom do 30 km od grada",
    "type": "text",
    "links": false
  },
  "Čime se vaši klijenti bave": {
    "example": "Zaposleni ljudi i vlasnici manjih firmi",
    "type": "text",
    "links": false
  },
  "Glavni problem klijenata": {
    "example": "Nemaju vremena da sami redovno održavaju prostor.",
    "type": "text",
    "links": false
  },
  "Šta ih koči (Cena / Strah / Nepoverenje / Nešto drugo)": {
    "example": "Najviše ih brinu cena i poverenje.",
    "type": "multi",
    "options": [
      "Cena",
      "Strah",
      "Nepoverenje",
      "Nešto drugo",
      "Ne znam"
    ],
    "links": false
  },
  "Jezici klijenata (Srpski/hrvatski/bosanski / Nemački / Engleski / Turski / Drugi)": {
    "example": "Naši klijenti govore nemački i srpski.",
    "type": "multi",
    "options": [
      "Srpski/hrvatski/bosanski",
      "Nemački",
      "Engleski",
      "Turski",
      "Drugi"
    ],
    "links": false
  },
  "Područje iz kog dolaze": {
    "example": "Beč, Baden i Mödling",
    "type": "text",
    "links": false
  },
  "Tri razloga zbog kojih bi klijenti trebalo da izaberu vas umesto konkurencije": {
    "example": "1. Dolazimo u dogovoreno vreme\n2. Stalni tim\n3. Jasne cene bez doplate",
    "type": "text",
    "links": false
  },
  "Iskustvo, sertifikati, licence, nagrade ili članstva": {
    "example": "Poslujemo 8 godina; sertifikat navodimo samo ako ga imamo.",
    "type": "text",
    "links": false
  },
  "Garancija, besplatna procena ili prvi pregled gratis": {
    "example": "Besplatna procena pre ponude; ako nemate pogodnost, napišite „Nemamo“.",
    "type": "text",
    "links": false
  },
  "Recenzije klijenata ili link ka Google recenzijama": {
    "example": "Link do Google profila sa recenzijama ili kratka izjava klijenta uz dozvolu za objavljivanje.",
    "type": "text",
    "links": true
  },
  "Konkurenti sa linkovima": {
    "example": "Firma Primer — https://example.com/konkurent",
    "type": "text",
    "links": true
  },
  "Šta posetilac treba da uradi (Pozove telefonom / Pošalje poruku preko forme / Piše na WhatsApp / Zakaže termin online / Dođe u radnju / Traži ponudu)": {
    "example": "Želim da posetilac pošalje upit i piše na WhatsApp.",
    "type": "multi",
    "options": [
      "Pozove telefonom",
      "Pošalje poruku preko forme",
      "Piše na WhatsApp",
      "Zakaže termin online",
      "Dođe u radnju",
      "Traži ponudu"
    ],
    "links": false
  },
  "Tekst glavnog dugmeta": {
    "example": "Zatražite besplatnu ponudu",
    "type": "text",
    "links": false
  },
  "Mejl za upite sa stranice": {
    "example": "upiti@primer.at",
    "type": "text",
    "links": false
  },
  "Pitanja za kontakt formu": {
    "example": "Ime, telefon, email, vrsta usluge i grad",
    "type": "text",
    "links": false
  },
  "Radno vreme": {
    "example": "Ponedeljak–petak 08:00–18:00; subota po dogovoru",
    "type": "text",
    "links": false
  },
  "Da li imate logo? (Da, poslaću ga na office@marketizo.com / Ne, treba mi novi / Imam, ali je loš kvalitet)": {
    "example": "Imamo logo i poslaćemo ga mejlom.",
    "type": "single",
    "options": [
      "Da, poslaću ga na office@marketizo.com",
      "Ne, treba mi novi",
      "Imam, ali je loš kvalitet"
    ],
    "links": false
  },
  "Boje firme ili HEX kodovi": {
    "example": "Tamnoplava #16324F i bela #FFFFFF",
    "type": "text",
    "links": false
  },
  "Utisak koji stranica treba da ostavlja (Ozbiljno i profesionalno / Toplo i porodično / Moderno i minimalistički / Luksuzno i skupo / Energično i mlado / Tradicionalno i pouzdano)": {
    "example": "Želimo ozbiljan i profesionalan utisak.",
    "type": "single",
    "options": [
      "Ozbiljno i profesionalno",
      "Toplo i porodično",
      "Moderno i minimalistički",
      "Luksuzno i skupo",
      "Energično i mlado",
      "Tradicionalno i pouzdano"
    ],
    "links": false
  },
  "Linkovi dizajna koji vam se dopadaju i šta tačno": {
    "example": "https://example.com — dopadaju nam se pregledan raspored i velike fotografije.",
    "type": "text",
    "links": true
  },
  "Šta ne želite na stranici": {
    "example": "Ne želimo animacije, jarke boje i automatsko puštanje videa.",
    "type": "text",
    "links": false
  },
  "Da li imate svoje fotografije? (Da, poslaću na office@marketizo.com / Nemam, koristite fotografije iz baze / Imam, ali malo, dopunite fotografijama iz baze)": {
    "example": "Imamo nekoliko svojih fotografija, a ostalo dopunite fotografijama iz baze.",
    "type": "single",
    "options": [
      "Da, poslaću na office@marketizo.com",
      "Nemam, koristite fotografije iz baze",
      "Imam, ali malo, dopunite fotografijama iz baze"
    ],
    "links": false
  },
  "Da li već imate domen? (Da, imam i znam podatke za pristup / Da, imam ali ne znam podatke za pristup / Ne, treba mi novi domen; ne unosite lozinke)": {
    "example": "Imamo domen i možemo obezbediti pristup; lozinku ne pišemo ovde.",
    "type": "single",
    "options": [
      "Da, imam i znam podatke za pristup",
      "Da, imam ali ne znam podatke za pristup",
      "Ne, treba mi novi domen"
    ],
    "links": false
  },
  "Ako imate domen, navedite domen i registrar": {
    "example": "primer.at — registrar: firma kod koje ste kupili domen; ako ne znate, napišite „Ne znam“.",
    "type": "text",
    "links": true
  },
  "Ako vam treba novi domen, navedite 2–3 željena imena domena": {
    "example": "primer-servis.at\nprimer-wien.at\nprimer-service.at",
    "type": "text",
    "links": true
  },
  "Puni pravni naziv firme": {
    "example": "Aurora Reinigung e.U. — prepišite tačan naziv iz registracije firme.",
    "type": "text",
    "links": false
  },
  "Pravna forma (Einzelunternehmen / GmbH / OG / KG)": {
    "example": "Einzelunternehmen — ako niste sigurni, prepišite oblik iz registracije.",
    "type": "single",
    "options": [
      "Einzelunternehmen",
      "GmbH",
      "OG",
      "KG",
      "Drugo",
      "Ne znam"
    ],
    "links": false
  },
  "Puna adresa sedišta firme (ulica i broj, mesto, poštanski broj, država)": {
    "example": "Primerstraße 12/3, 1100 Wien, Austrija",
    "type": "text",
    "links": false
  },
  "Ime vlasnika ili Geschäftsführera": {
    "example": "Ana Petrović",
    "type": "text",
    "links": false
  },
  "UID/ATU broj": {
    "example": "Prepišite svoj ATU broj; ako ga nemate, napišite „Nemamo“.",
    "type": "text",
    "links": false
  },
  "Firmenbuchnummer": {
    "example": "Prepišite Firmenbuchnummer iz registra; ako ne postoji, napišite „Nije primenljivo“.",
    "type": "text",
    "links": false
  },
  "Firmenbuchgericht": {
    "example": "Prepišite nadležni sud iz registra; ako nije primenljivo, tako i napišite.",
    "type": "text",
    "links": false
  },
  "Predmet delatnosti i Gewerbe kako je upisano": {
    "example": "Prepišite tačan naziv delatnosti iz Gewerbeschein-a.",
    "type": "text",
    "links": false
  },
  "Nadležna Behörde": {
    "example": "Nadležni Magistrat ili Bezirkshauptmannschaft — prepišite sa dokumenta ili napišite „Ne znam“.",
    "type": "text",
    "links": false
  },
  "Članstvo u Wirtschaftskammer (Da, WKO Wien / Da, druga savezna pokrajina / Ne)": {
    "example": "Članovi smo WKO Wien.",
    "type": "single",
    "options": [
      "Da, WKO Wien",
      "Da, druga savezna pokrajina",
      "Ne",
      "Ne znam"
    ],
    "links": false
  },
  "Zvanični mejl firme za Impressum": {
    "example": "office@primer.at",
    "type": "text",
    "links": false
  },
  "Zvanični telefon firme za Impressum": {
    "example": "+43 660 123 4567",
    "type": "text",
    "links": false
  },
  "Odgovorno lice za zaštitu podataka": {
    "example": "Ana Petrović, office@primer.at",
    "type": "text",
    "links": false
  },
  "Da li planirate slanje newslettera ili mejlova klijentima preko ove stranice? (Da / Ne / Možda kasnije)": {
    "example": "Newsletter možda planiramo kasnije.",
    "type": "single",
    "options": [
      "Da",
      "Ne",
      "Možda kasnije"
    ],
    "links": false
  },
  "Alati za merenje (Google Analytics / Meta Pixel / Google Ads praćenje / Nijedan / Ne znam – savetujte me)": {
    "example": "Želimo Google Analytics i Meta Pixel; ako niste sigurni, izaberite pomoć tima.",
    "type": "multi",
    "options": [
      "Google Analytics",
      "Meta Pixel",
      "Google Ads praćenje",
      "Nijedan",
      "Ne znam – savetujte me"
    ],
    "links": false
  },
  "Da li već imate Meta Pixel ili Google Analytics nalog? (Da / Ne / Ne znam)": {
    "example": "Ne znamo da li već postoji nalog.",
    "type": "single",
    "options": [
      "Da",
      "Ne",
      "Ne znam"
    ],
    "links": false
  },
  "Datum do kada stranica treba da bude gotova": {
    "example": "15.12.2026. ili „Rok nije fiksan“.",
    "type": "text",
    "links": false
  },
  "Dodatne napomene": {
    "example": "Imamo novu uslugu od januara koju želimo posebno da istaknemo.",
    "type": "text",
    "links": false
  },
  "Potvrda: Potvrđujem da su unete informacije namenjene pripremi i izradi mog web sajta i da ću slike, logo i druge materijale poslati na office@marketizo.com ili dostaviti link do njih. (Napišite „Potvrđujem“ ili navedite šta treba razjasniti.)": {
    "example": "Potvrđujem; ako nešto nije jasno, navedite šta želite da proverimo.",
    "type": "text",
    "links": false
  },
  "Firmenname, wie er auf der Website erscheinen soll": {
    "example": "Studio Aurora",
    "type": "text",
    "links": false
  },
  "Vor- und Nachname": {
    "example": "Anna Berger",
    "type": "text",
    "links": false
  },
  "E-Mail-Adresse für Rückfragen": {
    "example": "anna@example.at",
    "type": "text",
    "links": false
  },
  "Telefon / WhatsApp": {
    "example": "+43 660 123 4567",
    "type": "text",
    "links": false
  },
  "Firmenadresse mit Straße, Hausnummer, PLZ, Ort und Land": {
    "example": "Musterstraße 12, 1100 Wien, Österreich",
    "type": "text",
    "links": false
  },
  "Links zu Ihrer Website und Ihren Profilen auf Instagram oder Facebook": {
    "example": "https://example.at",
    "type": "text",
    "links": true
  },
  "Was bieten Sie an? Erklären Sie es so, wie Sie es einem Nachbarn erzählen würden.": {
    "example": "Wir renovieren Bäder und kümmern uns um alles vom Abbau bis zur letzten Fliese.",
    "type": "text",
    "links": false
  },
  "Welche Leistungen bieten Sie an? Beginnen Sie mit der wichtigsten und schreiben Sie jede Leistung in eine eigene Zeile.": {
    "example": "Badsanierung, Fliesenverlegung, Reparaturen – bitte einzeln auflisten.",
    "type": "text",
    "links": false
  },
  "Welche Leistung ist für Sie am profitabelsten und soll im Mittelpunkt stehen?": {
    "example": "Komplettsanierung von Bädern",
    "type": "text",
    "links": false
  },
  "Sollen Preise auf der Website stehen? (Alle Preise / Nur Ab-Preise / Keine Preise / Ich wünsche mir eine Empfehlung)": {
    "example": "Bei individuellen Angeboten eignen sich oft Einstiegspreise.",
    "type": "single",
    "links": false,
    "options": [
      "Alle Preise",
      "Nur Ab-Preise",
      "Keine Preise",
      "Ich wünsche mir eine Empfehlung"
    ]
  },
  "Bitte geben Sie Ihre Preise an oder verlinken Sie Ihre Preisliste.": {
    "example": "Erstberatung ab 80 € oder „Keine Preisangaben“",
    "type": "text",
    "links": true
  },
  "Wer gehört überwiegend zu Ihrer Kundschaft? (Überwiegend Frauen / Überwiegend Männer / Etwa gleich viele Frauen und Männer)": {
    "example": "Wählen Sie die passendste Angabe.",
    "type": "single",
    "links": false,
    "options": [
      "Überwiegend Frauen",
      "Überwiegend Männer",
      "Etwa gleich viele Frauen und Männer"
    ]
  },
  "Wie alt ist Ihre Kundschaft typischerweise?": {
    "example": "35 bis 60 Jahre",
    "type": "text",
    "links": false
  },
  "Wo wohnt Ihre Kundschaft?": {
    "example": "In Einfamilienhäusern im Wiener Umland",
    "type": "text",
    "links": false
  },
  "Was macht Ihre Kundschaft beruflich?": {
    "example": "Viele sind angestellt oder selbstständig.",
    "type": "text",
    "links": false
  },
  "Welches Problem möchte Ihre Kundschaft lösen?": {
    "example": "Das alte Bad soll barrierefrei werden.",
    "type": "text",
    "links": false
  },
  "Was hält Interessierte von einer Anfrage oder einem Auftrag ab? (Preis / Bedenken oder Ängste / Fehlendes Vertrauen / Sonstiges / Weiß ich nicht)": {
    "example": "Zum Beispiel die Sorge vor unerwarteten Kosten.",
    "type": "multi",
    "links": false,
    "options": [
      "Preis",
      "Bedenken oder Ängste",
      "Fehlendes Vertrauen",
      "Sonstiges",
      "Weiß ich nicht"
    ]
  },
  "Welche Sprachen spricht Ihre Kundschaft? (Serbisch, Kroatisch oder Bosnisch / Deutsch / Englisch / Türkisch / Andere Sprachen)": {
    "example": "Bitte wählen Sie alle zutreffenden Sprachen aus.",
    "type": "multi",
    "links": false,
    "options": [
      "Serbisch, Kroatisch oder Bosnisch",
      "Deutsch",
      "Englisch",
      "Türkisch",
      "Andere Sprachen"
    ]
  },
  "Aus welchem Gebiet kommen Ihre Kundinnen und Kunden?": {
    "example": "Wien und Umgebung im Umkreis von 30 km",
    "type": "text",
    "links": false
  },
  "Welche drei Gründe sprechen für Sie im Vergleich zu anderen Anbietern?": {
    "example": "Fixpreise, persönliche Betreuung und kurze Wartezeiten",
    "type": "text",
    "links": false
  },
  "Welche Erfahrung, Zertifikate, Berechtigungen, Auszeichnungen oder Mitgliedschaften haben Sie?": {
    "example": "Meisterbetrieb seit 2012",
    "type": "text",
    "links": false
  },
  "Bieten Sie Garantien, kostenlose Kostenvoranschläge oder einen kostenlosen Ersttermin an?": {
    "example": "Die erste Besichtigung ist kostenlos.",
    "type": "text",
    "links": false
  },
  "Kundenbewertungen oder Link zu Ihren Google-Rezensionen": {
    "example": "Fügen Sie eine Bewertung oder den Link zu Ihrem Unternehmensprofil ein.",
    "type": "text",
    "links": true
  },
  "Wer sind Ihre Mitbewerber? Bitte geben Sie Links an.": {
    "example": "Musterbetrieb – https://example.org",
    "type": "text",
    "links": true
  },
  "Was sollen Besucherinnen und Besucher auf Ihrer Website tun? (Anrufen / Kontaktformular ausfüllen / Über WhatsApp schreiben / Online einen Termin buchen / Ins Geschäft kommen / Ein Angebot anfordern)": {
    "example": "Wählen Sie die gewünschten Kontaktwege aus.",
    "type": "multi",
    "links": false,
    "options": [
      "Anrufen",
      "Kontaktformular ausfüllen",
      "Über WhatsApp schreiben",
      "Online einen Termin buchen",
      "Ins Geschäft kommen",
      "Ein Angebot anfordern"
    ]
  },
  "Welcher Text soll auf der wichtigsten Schaltfläche stehen?": {
    "example": "Jetzt Beratung buchen",
    "type": "text",
    "links": false
  },
  "An welche E-Mail-Adresse sollen Anfragen über die Website gehen?": {
    "example": "anfragen@example.at",
    "type": "text",
    "links": false
  },
  "Was soll das Kontaktformular abfragen?": {
    "example": "Name, Telefonnummer, gewünschte Leistung und Nachricht",
    "type": "text",
    "links": false
  },
  "Öffnungszeiten": {
    "example": "Montag bis Freitag von 8 bis 17 Uhr",
    "type": "text",
    "links": false
  },
  "Haben Sie ein Logo? (Ja, ich schicke es an office@marketizo.com / Nein, ich brauche ein neues Logo / Ja, aber die Qualität ist schlecht)": {
    "example": "Eine Vektordatei ist ideal.",
    "type": "single",
    "links": false,
    "options": [
      "Ja, ich schicke es an office@marketizo.com",
      "Nein, ich brauche ein neues Logo",
      "Ja, aber die Qualität ist schlecht"
    ]
  },
  "Firmenfarben oder HEX-Farbcodes": {
    "example": "Dunkelblau #123456 und Weiß",
    "type": "text",
    "links": false
  },
  "Welchen Eindruck soll Ihre Website vermitteln? (Seriös und professionell / Herzlich und familiär / Modern und minimalistisch / Luxuriös und exklusiv / Jung und dynamisch / Traditionell und zuverlässig)": {
    "example": "Wählen Sie die Stilrichtung, die am besten zu Ihnen passt.",
    "type": "single",
    "links": false,
    "options": [
      "Seriös und professionell",
      "Herzlich und familiär",
      "Modern und minimalistisch",
      "Luxuriös und exklusiv",
      "Jung und dynamisch",
      "Traditionell und zuverlässig"
    ]
  },
  "Welche Websites gefallen Ihnen und warum? Bitte fügen Sie Links hinzu.": {
    "example": "https://example.org – die großen Bilder und die klare Navigation",
    "type": "text",
    "links": true
  },
  "Was möchten Sie auf Ihrer Website vermeiden?": {
    "example": "Automatisch startende Videos",
    "type": "text",
    "links": false
  },
  "Haben Sie eigene Fotos? (Ja, ich schicke sie an office@marketizo.com / Nein, bitte verwenden Sie Bilder aus einer Bilddatenbank / Ja, bitte ergänzen Sie meine Fotos mit Bildern aus einer Bilddatenbank)": {
    "example": "Zum Beispiel Fotos Ihres Teams oder Ihrer Projekte.",
    "type": "single",
    "links": false,
    "options": [
      "Ja, ich schicke sie an office@marketizo.com",
      "Nein, bitte verwenden Sie Bilder aus einer Bilddatenbank",
      "Ja, bitte ergänzen Sie meine Fotos mit Bildern aus einer Bilddatenbank"
    ]
  },
  "Haben Sie bereits eine Domain? (Ja, ich habe Zugriff / Ja, aber mir fehlen die Zugangsdaten / Nein, ich brauche eine neue Domain)": {
    "example": "Bitte geben Sie keine Passwörter oder Zugangsdaten ein.",
    "type": "single",
    "links": false,
    "options": [
      "Ja, ich habe Zugriff",
      "Ja, aber mir fehlen die Zugangsdaten",
      "Nein, ich brauche eine neue Domain"
    ]
  },
  "Falls vorhanden, nennen Sie bitte Ihre Domain und den Anbieter, bei dem sie registriert ist.": {
    "example": "example.at bei einem österreichischen Hosting-Anbieter oder „Nicht zutreffend“",
    "type": "text",
    "links": true
  },
  "Falls Sie eine neue Domain benötigen, welche zwei bis drei Namen wünschen Sie sich?": {
    "example": "meinbetrieb.at, meinbetrieb-wien.at oder „Nicht zutreffend“",
    "type": "text",
    "links": true
  },
  "Vollständiger Firmenname laut Registrierung": {
    "example": "Musterbetrieb GmbH",
    "type": "text",
    "links": false
  },
  "Rechtsform (Einzelunternehmen / GmbH / OG / KG / Andere Rechtsform / Weiß ich nicht)": {
    "example": "Bitte übernehmen Sie die Angabe aus Ihren Firmenunterlagen.",
    "type": "single",
    "links": false,
    "options": [
      "Einzelunternehmen",
      "GmbH",
      "OG",
      "KG",
      "Andere Rechtsform",
      "Weiß ich nicht"
    ]
  },
  "Vollständige Anschrift des Firmensitzes mit Straße, Hausnummer, PLZ, Ort und Land": {
    "example": "Musterstraße 12, 1100 Wien, Österreich",
    "type": "text",
    "links": false
  },
  "Name der Inhaberin, des Inhabers oder der Geschäftsführung": {
    "example": "Anna Berger",
    "type": "text",
    "links": false
  },
  "Umsatzsteuer-Identifikationsnummer (UID)": {
    "example": "ATU12345678 oder „Nicht vorhanden“",
    "type": "text",
    "links": false
  },
  "Firmenbuchnummer (FN)": {
    "example": "FN 123456 a oder „Nicht eingetragen“",
    "type": "text",
    "links": false
  },
  "Zuständiges Firmenbuchgericht": {
    "example": "Handelsgericht Wien",
    "type": "text",
    "links": false
  },
  "Unternehmensgegenstand und genauer Wortlaut der Gewerbeberechtigung": {
    "example": "Bitte übernehmen Sie den Wortlaut aus Ihrem GISA-Auszug.",
    "type": "text",
    "links": false
  },
  "Zuständige Gewerbebehörde": {
    "example": "Magistrat der Stadt Wien",
    "type": "text",
    "links": false
  },
  "Sind Sie Mitglied der Wirtschaftskammer? (Ja, Wirtschaftskammer Wien / Ja, in einem anderen Bundesland / Nein / Weiß ich nicht)": {
    "example": "Bitte geben Sie gegebenenfalls das Bundesland an.",
    "type": "single",
    "links": false,
    "options": [
      "Ja, Wirtschaftskammer Wien",
      "Ja, in einem anderen Bundesland",
      "Nein",
      "Weiß ich nicht"
    ]
  },
  "Offizielle E-Mail-Adresse für das Impressum": {
    "example": "office@example.at",
    "type": "text",
    "links": false
  },
  "Offizielle Telefonnummer für das Impressum": {
    "example": "+43 1 123 4567",
    "type": "text",
    "links": false
  },
  "Wer ist für den Datenschutz zuständig?": {
    "example": "Anna Berger, datenschutz@example.at",
    "type": "text",
    "links": false
  },
  "Möchten Sie über die Website Newsletter oder andere E-Mails an Ihre Kundschaft versenden? (Ja / Nein / Vielleicht später)": {
    "example": "Zum Beispiel monatliche Angebote.",
    "type": "single",
    "links": false,
    "options": [
      "Ja",
      "Nein",
      "Vielleicht später"
    ]
  },
  "Welche Dienste möchten Sie zur Erfolgsmessung nutzen? (Google Analytics / Meta Pixel / Google Ads Conversion-Tracking / Keine / Ich wünsche mir eine Empfehlung)": {
    "example": "Wählen Sie die gewünschten Dienste aus.",
    "type": "multi",
    "links": false,
    "options": [
      "Google Analytics",
      "Meta Pixel",
      "Google Ads Conversion-Tracking",
      "Keine",
      "Ich wünsche mir eine Empfehlung"
    ]
  },
  "Nutzen Sie bereits ein Meta Pixel oder haben Sie ein Google-Analytics-Konto? (Ja / Nein / Weiß ich nicht)": {
    "example": "Sie können unten ergänzen, welchen Dienst Sie nutzen.",
    "type": "single",
    "links": false,
    "options": [
      "Ja",
      "Nein",
      "Weiß ich nicht"
    ]
  },
  "Bis wann soll die Website fertig sein?": {
    "example": "Bis Ende März oder „Kein fixer Termin“",
    "type": "text",
    "links": false
  },
  "Weitere Anmerkungen": {
    "example": "Ab Jänner möchten wir eine neue Leistung hervorheben. Falls Sie nichts ergänzen möchten, schreiben Sie „Keine“.",
    "type": "text",
    "links": false
  },
  "Ich bestätige, dass meine Angaben zur Planung und Erstellung meiner Website bestimmt sind und dass ich Fotos, Logo und weitere Materialien an office@marketizo.com sende oder per Link bereitstelle.": {
    "example": "Schreiben Sie „Ich bestätige“ oder teilen Sie uns mit, was noch zu klären ist.",
    "type": "text",
    "links": false
  }
};
function decode(value,options){const lines=String(value||'').split('\n');return {selected:options.filter(o=>lines.includes(o)),detail:lines.filter(l=>!options.includes(l)).join('\n')};}
function encode(selected,detail){return [...selected,String(detail||'').trim()].filter(Boolean).join('\n');}
const api={fields,decode,encode};
if(typeof module==='object'&&module.exports)module.exports=api;else root.MarketizoWebsiteFields=api;
})(typeof window!=='undefined'?window:globalThis);
