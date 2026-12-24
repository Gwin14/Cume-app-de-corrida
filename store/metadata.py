"""App Store metadata for Cume, one entry per App Store Connect locale.
Run: python3 store/metadata.py  -> validates limits and writes store/metadata.json"""
import json, pathlib, re, sys, unicodedata

SITE = "https://gwin14.github.io/Cume-app-de-corrida"
EULA = "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/"

EN = f"""Every run and every walk is a climb. With Cume, the distance you cover becomes altitude on real mountains, skyscrapers and monuments, from Kilimanjaro to the Eiffel Tower to Everest.

Pick a summit, press start, and watch yourself rise. Run it, walk it, hike it, take the treadmill or the stairs. Every meter counts.

RUN AND WALK TRACKER
• GPS tracking with live pace, distance, elevation and splits
• Steps and cadence in every activity, with the phone pedometer on the treadmill
• Voice coach for splits, checkpoints and encouragement
• Goals by distance or time, intervals for beginners, and a ghost to race against yourself
• Live Activity on the Lock Screen and Home Screen widgets

A VIRTUAL CHALLENGE THAT KEEPS YOU MOVING
• Checkpoints with real facts along each route to the top
• Seasons with a deadline and an exclusive medal
• Daily missions, streaks and achievements
• Group expeditions: climb the same summit with friends, or challenge one of them to get there first

YOUR RUN, IN 3D
• Replay any route in a 3D flyover, with your photos at the exact spot you took them
• Share cards made for your story

WORKS WITH APPLE HEALTH
Cume reads your runs, walks and hikes from Apple Health, including the ones from your watch, and can save your activities there.

NO ACCOUNT. NO ADS.
Your routes and location stay on your iPhone. Group expeditions sync through iCloud and share only your name, photo and altitude.

FREE, FOREVER
Unlimited tracking, GPS, voice coach, streaks, medals and 16 summits. Anything you have started or conquered never gets locked.

CUME PRO
• 30 more summits, 46 in total, including Everest, Fuji and the Matterhorn
• Every season
• Unlimited 3D videos of your routes
• Heart rate zones, running dynamics and fitness trends
• As many group expeditions as you like. Your guests don't pay

Choose monthly, yearly with a 7-day free trial, or a one-time lifetime purchase. Subscriptions renew automatically unless cancelled at least 24 hours before the end of the period. Manage or cancel anytime in your App Store account settings.

Using GPS in the background for a long time can reduce battery life. Cume is not a medical device.

Terms of Use: {EULA}
Privacy Policy: {SITE}/en/privacy.html"""

PT = f"""Cada corrida e cada caminhada é uma subida. No Cume, a distância que você percorre vira altitude em montanhas, arranha-céus e monumentos reais, do Pão de Açúcar à Torre Eiffel e ao Everest.

Escolha um cume, toque em iniciar e veja você subir. Correndo, caminhando, na trilha, na esteira ou na escada. Cada metro conta.

CORRIDA E CAMINHADA COM GPS
• Ritmo, distância, elevação e parciais ao vivo
• Passos e cadência em cada atividade, com o pedômetro do celular na esteira
• Treinador por voz para parciais, marcos e incentivo
• Meta por distância ou tempo, intervalado para iniciantes e um fantasma para você correr contra si mesmo
• Atividade ao Vivo na Tela Bloqueada e widgets na Tela de Início

UM DESAFIO VIRTUAL QUE NÃO DEIXA VOCÊ PARAR
• Marcos com fatos reais ao longo de cada rota até o topo
• Temporadas com prazo e medalha exclusiva
• Missões do dia, sequência e conquistas
• Expedições em grupo: suba o mesmo cume com amigos, ou desafie um deles a chegar primeiro

SUA CORRIDA EM 3D
• Reveja qualquer percurso em um sobrevoo 3D, com as suas fotos no ponto exato em que foram tiradas
• Cards prontos para o seu story

FUNCIONA COM O APP SAÚDE
O Cume lê suas corridas, caminhadas e trilhas do Saúde da Apple, inclusive as do seu relógio, e pode salvar suas atividades lá.

SEM CADASTRO. SEM ANÚNCIOS.
Suas rotas e sua localização ficam no seu iPhone. As expedições em grupo sincronizam pelo iCloud e compartilham só nome, foto e altitude.

GRÁTIS PARA SEMPRE
Registro ilimitado, GPS, voz, sequência, medalhas e 16 cumes. O que você começou ou conquistou nunca é bloqueado.

CUME PRO
• Mais 30 cumes, 46 no total, incluindo Everest, Fuji e Matterhorn
• Todas as temporadas
• Vídeos 3D ilimitados dos seus percursos
• Zonas de frequência cardíaca, dinâmica de corrida e tendências de condicionamento
• Quantas expedições em grupo você quiser. Seus convidados não pagam

Escolha mensal, anual com 7 dias grátis ou vitalício em pagamento único. As assinaturas renovam automaticamente, a menos que sejam canceladas pelo menos 24 horas antes do fim do período. Gerencie ou cancele quando quiser nos ajustes da sua conta da App Store.

O uso prolongado do GPS em segundo plano pode reduzir a duração da bateria. O Cume não é um dispositivo médico.

Termos de Uso: {EULA}
Política de Privacidade: {SITE}/pt/privacy.html"""

ES = f"""Cada carrera y cada caminata es una subida. Con Cume, la distancia que recorres se convierte en altitud en montañas, rascacielos y monumentos reales, de la Sagrada Familia al Kilimanjaro y al Everest.

Elige una cumbre, pulsa iniciar y mira cómo subes. Corriendo, caminando, de senderismo, en la cinta o por las escaleras. Cada metro cuenta.

CORRER Y CAMINAR CON GPS
• Ritmo, distancia, desnivel y parciales en directo
• Pasos y cadencia en cada actividad, con el podómetro del móvil en la cinta
• Entrenador por voz para parciales, hitos y ánimo
• Objetivos por distancia o tiempo, intervalos para principiantes y un fantasma para competir contra ti
• Actividad en Vivo en la pantalla bloqueada y widgets en la pantalla de inicio

UN RETO VIRTUAL QUE TE MANTIENE EN MARCHA
• Hitos con datos reales en cada ruta hasta la cima
• Temporadas con fecha límite y medalla exclusiva
• Misiones diarias, rachas y logros
• Expediciones en grupo: sube la misma cumbre con amigos, o reta a uno a llegar primero

TU CARRERA EN 3D
• Revive cualquier ruta en un vuelo 3D, con tus fotos en el punto exacto donde las hiciste
• Tarjetas listas para tu historia

FUNCIONA CON SALUD
Cume lee tus carreras, caminatas y rutas de senderismo de la app Salud de Apple, también las de tu reloj, y puede guardar allí tus actividades.

SIN CUENTA. SIN ANUNCIOS.
Tus rutas y tu ubicación se quedan en tu iPhone. Las expediciones en grupo se sincronizan con iCloud y solo comparten nombre, foto y altitud.

GRATIS PARA SIEMPRE
Registro ilimitado, GPS, voz, rachas, medallas y 16 cumbres. Lo que hayas empezado o conquistado nunca se bloquea.

CUME PRO
• 30 cumbres más, 46 en total, con el Everest, el Fuji y el Cervino
• Todas las temporadas
• Vídeos 3D ilimitados de tus rutas
• Zonas de frecuencia cardíaca, dinámica de carrera y tendencias de forma física
• Todas las expediciones en grupo que quieras. Tus invitados no pagan

Elige mensual, anual con 7 días gratis o de por vida en un solo pago. Las suscripciones se renuevan automáticamente salvo que las canceles al menos 24 horas antes del final del periodo. Gestiona o cancela cuando quieras en los ajustes de tu cuenta de App Store.

El uso prolongado del GPS en segundo plano puede reducir la duración de la batería. Cume no es un dispositivo médico.

Condiciones de uso: {EULA}
Política de privacidad: {SITE}/en/privacy.html"""

FR = f"""Chaque course et chaque marche est une ascension. Avec Cume, la distance parcourue devient de l'altitude sur de vraies montagnes, gratte-ciel et monuments, de la tour Eiffel au Kilimandjaro et à l'Everest.

Choisissez un sommet, démarrez et regardez-vous monter. En courant, en marchant, en randonnée, sur tapis ou dans les escaliers. Chaque mètre compte.

COURSE ET MARCHE AVEC GPS
• Allure, distance, dénivelé et temps intermédiaires en direct
• Pas et cadence pour chaque activité, avec le podomètre du téléphone sur tapis
• Coach vocal pour les temps, les étapes et les encouragements
• Objectifs de distance ou de temps, fractionné pour débuter et un fantôme pour courir contre vous-même
• Activité en direct sur l'écran verrouillé et widgets sur l'écran d'accueil

UN DÉFI VIRTUEL QUI VOUS FAIT BOUGER
• Des étapes avec de vraies anecdotes tout au long de la montée
• Des saisons avec une date limite et une médaille exclusive
• Missions du jour, séries et succès
• Expéditions en groupe : gravissez le même sommet entre amis, ou défiez l'un d'eux d'arriver le premier

VOTRE COURSE EN 3D
• Revivez chaque parcours en survol 3D, avec vos photos à l'endroit exact où vous les avez prises
• Des cartes prêtes à partager en story

COMPATIBLE AVEC SANTÉ
Cume lit vos courses, marches et randonnées dans l'app Santé d'Apple, y compris celles de votre montre, et peut y enregistrer vos activités.

SANS COMPTE. SANS PUB.
Vos parcours et votre position restent sur votre iPhone. Les expéditions en groupe se synchronisent via iCloud et ne partagent que votre nom, votre photo et votre altitude.

GRATUIT, POUR TOUJOURS
Suivi illimité, GPS, voix, séries, médailles et 16 sommets. Ce que vous avez commencé ou conquis n'est jamais verrouillé.

CUME PRO
• 30 sommets de plus, 46 au total, dont l'Everest, le Fuji et le Cervin
• Toutes les saisons
• Vidéos 3D illimitées de vos parcours
• Zones de fréquence cardiaque, dynamique de course et tendances de forme
• Autant d'expéditions en groupe que vous voulez. Vos invités ne paient pas

Choisissez mensuel, annuel avec 7 jours gratuits, ou à vie en un seul paiement. Les abonnements se renouvellent automatiquement sauf annulation au moins 24 heures avant la fin de la période. Gérez ou annulez à tout moment dans les réglages de votre compte App Store.

L'utilisation prolongée du GPS en arrière-plan peut réduire l'autonomie de la batterie. Cume n'est pas un dispositif médical.

Conditions d'utilisation : {EULA}
Politique de confidentialité : {SITE}/en/privacy.html"""

DE = f"""Jeder Lauf und jeder Spaziergang ist ein Aufstieg. Mit Cume wird deine Strecke zu Höhenmetern auf echten Bergen, Wolkenkratzern und Bauwerken, vom Eiffelturm über den Kilimandscharo bis zum Everest.

Wähle einen Gipfel, tippe auf Start und sieh dir beim Steigen zu. Laufend, gehend, wandernd, auf dem Laufband oder auf der Treppe. Jeder Meter zählt.

LAUFEN UND GEHEN MIT GPS
• Tempo, Distanz, Höhenmeter und Zwischenzeiten live
• Schritte und Schrittfrequenz bei jeder Aktivität, mit dem Schrittzähler des iPhone auf dem Laufband
• Sprachcoach für Zwischenzeiten, Etappen und Motivation
• Ziele nach Distanz oder Zeit, Intervalle für Einsteiger und ein Geist, gegen den du selbst läufst
• Live-Aktivität auf dem Sperrbildschirm und Widgets auf dem Home-Bildschirm

EINE VIRTUELLE CHALLENGE, DIE DICH IN BEWEGUNG HÄLT
• Etappen mit echten Fakten auf jeder Route zum Gipfel
• Saisons mit Frist und exklusiver Medaille
• Tägliche Missionen, Serien und Erfolge
• Gruppenexpeditionen: Besteigt denselben Gipfel gemeinsam, oder fordere jemanden heraus, zuerst oben zu sein

DEIN LAUF IN 3D
• Erlebe jede Route als 3D-Flug, mit deinen Fotos genau dort, wo du sie gemacht hast
• Karten, fertig für deine Story

FUNKTIONIERT MIT APPLE HEALTH
Cume liest deine Läufe, Spaziergänge und Wanderungen aus Apple Health, auch die von deiner Uhr, und kann deine Aktivitäten dort sichern.

KEIN KONTO. KEINE WERBUNG.
Deine Routen und dein Standort bleiben auf deinem iPhone. Gruppenexpeditionen werden über iCloud synchronisiert und teilen nur Name, Foto und Höhe.

FÜR IMMER KOSTENLOS
Unbegrenzte Aufzeichnung, GPS, Sprachcoach, Serien, Medaillen und 16 Gipfel. Was du begonnen oder bezwungen hast, wird nie gesperrt.

CUME PRO
• 30 weitere Gipfel, insgesamt 46, darunter Everest, Fuji und Matterhorn
• Alle Saisons
• Unbegrenzte 3D-Videos deiner Routen
• Herzfrequenzzonen, Laufdynamik und Fitnesstrends
• Beliebig viele Gruppenexpeditionen. Deine Gäste zahlen nichts

Wähle monatlich, jährlich mit 7 Tagen kostenlos oder einmalig für immer. Abos verlängern sich automatisch, wenn sie nicht mindestens 24 Stunden vor Ende des Zeitraums gekündigt werden. Verwalten oder kündigen kannst du jederzeit in den Einstellungen deines App Store-Accounts.

Längere GPS-Nutzung im Hintergrund kann die Batterielaufzeit verkürzen. Cume ist kein Medizinprodukt.

Nutzungsbedingungen: {EULA}
Datenschutz: {SITE}/en/privacy.html"""

IT = f"""Ogni corsa e ogni camminata è una salita. Con Cume la distanza che percorri diventa quota su montagne, grattacieli e monumenti reali, dalla Torre di Pisa al Kilimangiaro e all'Everest.

Scegli una vetta, premi avvia e guardati salire. Correndo, camminando, in trekking, sul tapis roulant o sulle scale. Ogni metro conta.

CORSA E CAMMINATA CON GPS
• Ritmo, distanza, dislivello e parziali in tempo reale
• Passi e cadenza in ogni attività, con il pedometro del telefono sul tapis roulant
• Coach vocale per parziali, tappe e incoraggiamento
• Obiettivi di distanza o tempo, intervalli per principianti e un fantasma per correre contro te stesso
• Attività in tempo reale sulla schermata di blocco e widget nella schermata Home

UNA SFIDA VIRTUALE CHE TI TIENE IN MOVIMENTO
• Tappe con curiosità reali lungo ogni percorso verso la vetta
• Stagioni con una scadenza e una medaglia esclusiva
• Missioni del giorno, serie e traguardi
• Spedizioni di gruppo: scala la stessa vetta con gli amici, o sfidane uno ad arrivare per primo

LA TUA CORSA IN 3D
• Rivivi ogni percorso in un volo 3D, con le tue foto nel punto esatto in cui le hai scattate
• Card pronte per la tua storia

FUNZIONA CON SALUTE
Cume legge corse, camminate ed escursioni dall'app Salute di Apple, comprese quelle del tuo orologio, e può salvare lì le tue attività.

SENZA ACCOUNT. SENZA PUBBLICITÀ.
I tuoi percorsi e la tua posizione restano sul tuo iPhone. Le spedizioni di gruppo si sincronizzano con iCloud e condividono solo nome, foto e quota.

GRATIS PER SEMPRE
Registrazione illimitata, GPS, voce, serie, medaglie e 16 vette. Ciò che hai iniziato o conquistato non viene mai bloccato.

CUME PRO
• Altre 30 vette, 46 in totale, tra cui Everest, Fuji e Cervino
• Tutte le stagioni
• Video 3D illimitati dei tuoi percorsi
• Zone di frequenza cardiaca, dinamica di corsa e tendenze di forma fisica
• Tutte le spedizioni di gruppo che vuoi. I tuoi ospiti non pagano

Scegli mensile, annuale con 7 giorni gratis o a vita con un solo pagamento. Gli abbonamenti si rinnovano automaticamente se non vengono annullati almeno 24 ore prima della fine del periodo. Gestisci o annulla quando vuoi nelle impostazioni del tuo account App Store.

L'uso prolungato del GPS in background può ridurre la durata della batteria. Cume non è un dispositivo medico.

Condizioni d'uso: {EULA}
Privacy: {SITE}/en/privacy.html"""

ES_MX = (ES.replace("Actividad en Vivo", "Actividad en vivo").replace("Vídeos", "Videos").replace("en directo", "en vivo")
         .replace("en la cinta", "en la caminadora").replace("podómetro del móvil", "podómetro del iPhone")
         .replace("de la Sagrada Familia al Kilimanjaro", "de la Pirámide del Sol al Kilimanjaro")
         .replace("donde las hiciste", "donde las tomaste").replace("pulsa iniciar", "toca iniciar"))
EN_GB = EN.replace("Every meter counts", "Every metre counts")

def entry(name, subtitle, keywords, promo, desc, lang):
    return dict(name=name, subtitle=subtitle, keywords=keywords, promo=promo, description=desc,
                privacy=f"{SITE}/{'pt' if lang == 'pt' else 'en'}/privacy.html",
                support=f"{SITE}/{'pt' if lang == 'pt' else 'en'}/support.html", marketing=f"{SITE}/")

LOCALES = {
    "en-US": entry("Running & Walk Tracker - Cume", "Conquer Virtual Run Challenges",
        "step,counter,pedometer,distance,activity,cardio,hike,gps,mountain,climb,everest,5k,mile,jog,race,map",
        "Turn every run and walk into a climb. Pick a real summit, press start and rise with each mile. 16 summits are free, forever.", EN, "en"),
    "en-GB": entry("Walk & Running Tracker - Cume", "Virtual Challenge: Climb Peaks",
        "conquer,step,counter,pedometer,distance,activity,cardio,hiking,gps,mountain,everest,5k,km,jog,race",
        "Turn every run and walk into a climb. Pick a real summit, press start and rise with every kilometre. 16 summits are free, forever.", EN_GB, "en"),
    "pt-BR": entry("Corrida e Caminhada GPS - Cume", "Desafio Virtual e Pedômetro",
        "contador,passos,treino,cardio,exercicio,correr,montanha,trilha,esteira,distancia,km,ritmo,escada,5k",
        "Transforme cada corrida e caminhada em uma subida. Escolha um cume real, toque em iniciar e suba a cada quilômetro. 16 cumes grátis, para sempre.", PT, "pt"),
    "es-ES": entry("Running y Caminar GPS - Cume", "Reto Virtual: Sube Montañas",
        "cuenta,pasos,podometro,cardio,actividad,deporte,correr,distancia,senderismo,ejercicio,cinta,km,cima",
        "Convierte cada carrera y caminata en una subida. Elige una cumbre real, pulsa iniciar y sube con cada kilómetro. 16 cumbres gratis, para siempre.", ES, "es"),
    "es-MX": entry("Correr y Caminar GPS - Cume", "Reto Virtual, Cardio y Cumbres",
        "entrenamiento,ejercicio,running,tracker,contador,pasos,podometro,distancia,recorrida,km,montaña,5k",
        "Convierte cada carrera y caminata en una subida. Elige una cumbre real, toca iniciar y sube con cada kilómetro. 16 cumbres gratis, para siempre.", ES_MX, "es"),
    "fr-FR": entry("Running & Marche GPS - Cume", "Défi Virtuel, Course et Cardio",
        "exercice,podometre,compteur,pas,pied,randonnée,montagne,sport,jogging,distance,km,tapis,trail,courir",
        "Transformez chaque course et chaque marche en ascension. Choisissez un vrai sommet et montez à chaque kilomètre. 16 sommets gratuits, pour toujours.", FR, "fr"),
    "de-DE": entry("Laufen & Gehen Tracker - Cume", "Virtuelle Challenge & Cardio",
        "schrittzähler,schritte,zähler,joggen,wandern,gps,berg,gipfel,distanz,km,laufband,lauf,sport,treppe",
        "Mach aus jedem Lauf und Spaziergang einen Aufstieg. Wähle einen echten Gipfel und steige mit jedem Kilometer. 16 Gipfel sind für immer gratis.", DE, "de"),
    "it": entry("Corsa e Camminata GPS - Cume", "Sfida Virtuale, Cardio e Vette",
        "contapassi,passi,conta,metri,camminare,correre,running,allenamento,montagna,trekking,distanza,km,5k",
        "Trasforma ogni corsa e camminata in una salita. Scegli una vetta reale e sali a ogni chilometro. 16 vette gratis, per sempre.", IT, "it"),
}

def norm(s): return "".join(c for c in unicodedata.normalize("NFD", s.lower()) if unicodedata.category(c) != "Mn")

if __name__ == "__main__":
    bad = 0
    for loc, m in LOCALES.items():
        lim = dict(name=30, subtitle=30, keywords=100, promo=170, description=4000)
        over = [k for k, n in lim.items() if len(m[k]) > n]
        kws = [norm(k) for k in m["keywords"].split(",")]
        visible = set(re.findall(r"\w+", norm(m["name"] + " " + m["subtitle"])))
        dup = [k for k in kws if k in visible or kws.count(k) > 1 or k + "s" in kws]
        flag = " ".join(filter(None, [f"OVER:{over}" if over else "", f"DUP:{dup}" if dup else "", "SPACE" if ", " in m["keywords"] else ""]))
        bad += bool(flag)
        print(f"{loc}: name {len(m['name'])} sub {len(m['subtitle'])} kw {len(m['keywords'])} promo {len(m['promo'])} desc {len(m['description'])} {flag or 'ok'}")
    pathlib.Path(__file__).with_name("metadata.json").write_text(json.dumps(LOCALES, ensure_ascii=False, indent=2))
    sys.exit(bool(bad))
