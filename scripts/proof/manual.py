"""Build the owner's Spanish submission guide. No external services are contacted."""
from pathlib import Path
from shutil import copyfile
from xml.sax.saxutils import escape

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, PageBreak, Table, TableStyle

ROOT = Path(__file__).resolve().parents[2]
DEST = ROOT / "docs/hackathon/archive/guia-entrega-2026-12-12.pdf"
DEST.parent.mkdir(parents=True, exist_ok=True)
INK, MUTED, ACCENT = colors.HexColor("#14272c"), colors.HexColor("#52646a"), colors.HexColor("#006c63")
styles = {
    "eyebrow": ParagraphStyle("eyebrow", fontName="Helvetica-Bold", fontSize=9, leading=13, textColor=ACCENT, spaceAfter=12),
    "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=25, leading=29, textColor=INK, spaceAfter=14),
    "h": ParagraphStyle("h", fontName="Helvetica-Bold", fontSize=13, leading=18, textColor=INK, spaceBefore=12, spaceAfter=6),
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=10.5, leading=15.5, textColor=INK, spaceAfter=8),
    "small": ParagraphStyle("small", fontName="Helvetica", fontSize=9, leading=13, textColor=MUTED, spaceAfter=7),
    "field": ParagraphStyle("field", fontName="Helvetica-Bold", fontSize=12, leading=16, textColor=INK, spaceBefore=7, spaceAfter=4),
    "copy": ParagraphStyle("copy", fontName="Helvetica", fontSize=10, leading=14, textColor=INK, spaceAfter=0),
}
story = []


def p(text, kind="body"):
    story.append(Paragraph(text, styles[kind]))


def link(label, url):
    return f'<a href="{escape(url, {chr(34): "&quot;"})}" color="#006c63"><u>{escape(label)}</u></a>'


def box(text):
    table = Table([[Paragraph(text, styles["copy"])]], colWidths=[491])
    table.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#eff6f4")),
        ("BOX", (0, 0), (-1, -1), .5, colors.HexColor("#c4d9d4")),
        ("LEFTPADDING", (0, 0), (-1, -1), 12), ("RIGHTPADDING", (0, 0), (-1, -1), 12),
        ("TOPPADDING", (0, 0), (-1, -1), 10), ("BOTTOMPADDING", (0, 0), (-1, -1), 10),
    ]))
    story.extend([table, Spacer(1, 10)])


def page(number, title):
    if number > 1:
        story.append(PageBreak())
    p(f"SNIFFER / LONG TAIL / PASO {number} DE 4", "eyebrow")
    p(title, "title")


PR = "https://github.com/MzzuMrz/sniffer/pull/5"
SITE = "https://sniffer.mmrzz.com"
EVENT = "https://superteam.fun/earn/hackathon/long-tail/"
VIDEO = "https://github.com/MzzuMrz/sniffer/raw/refs/heads/feat/hackathon-ready/web/public/proof/walkthrough.mp4"

page(1, "Aprobá la rama y publicá el sitio")
box("<b>Fecha límite: martes 15 de diciembre de 2026.</b><br/>Hasta las <b>20:59 de Argentina</b> (23:59 UTC). Hacelo con margen para que termine de procesarse el video.")
p("El código, las pruebas, las capturas, los PDFs y el video están preparados en <b>feat/hackathon-ready</b>. Esta guía cubre lo que falta hacer con tus cuentas. El sitio se actualiza cuando mergeás a main.")
p("1. Abrí y revisá el cambio", "h")
p(link("Abrir PR #5 en GitHub", PR) + ". En <b>Files changed</b> podés revisar los archivos. El PR reúne las mejoras del informe y la rama de la demo para la hackatón.")
p("Para ver la presentación antes de aprobar: " + link("descargar video de 28 segundos", VIDEO) + ". Las capturas y los PDFs están en " + link("web/public/proof", "https://github.com/MzzuMrz/sniffer/tree/feat/hackathon-ready/web/public/proof") + ".")
p("2. Comprobá los checks y aprobá", "h")
p("En el PR, esperá a que terminen los checks de <b>api, web, api-image, hackathon-proof y no-env</b>. Abrí cualquier fallo para ver su detalle. Si falta una corrida o queda en rojo, resolvelo antes de publicar.")
p("<b>Pendiente de cuenta:</b> el check <b>Workers Builds: sniffer</b> falló en la primera corrida de esta rama. " + link("Abrí el log de Cloudflare", "https://dash.cloudflare.com/676fe1f334786faefa5c85f0af47f728/workers/services/view/sniffer/production/builds/2878d9ca-48b1-4547-b3c8-206d47e87d3d") + "; requiere tu sesión. Contrastá su configuración con el paso 3 y repetí el build de prueba. No se pudo leer ese log desde GitHub.", "small")
p("Cuando estés conforme: <b>Ready for review</b> si sigue en Draft; después <b>Merge pull request</b> y <b>Confirm merge</b>. No necesitás aprobarte una revisión propia: el merge es tu autorización para publicar.")
p("3. Esperá la publicación en Cloudflare", "h")
p("Entrá a Cloudflare, abrí <b>Workers &amp; Pages → sniffer → Builds</b> y comprobá que el build de main termine correctamente. La configuración preparada es:")
box("Carpeta: <b>web</b><br/>Build: <b>pnpm run build</b><br/>Deploy: <b>npx wrangler deploy</b><br/><b>VITE_API_URL</b>: sin definir.<br/><b>VITE_SITE_URL</b>: https://sniffer.mmrzz.com")
p("Usá el Worker existente. Esta entrega sirve archivos estáticos y no necesita una VM, una base de datos ni claves de proveedores. Si la variable del sitio no estaba configurada, agregala y volvé a ejecutar el build.", "small")

page(2, "Probá el sitio y subí el video")
p("4. Hacé esta prueba en una ventana privada", "h")
p("Abrí " + link("sniffer.mmrzz.com/#proof", SITE + "/#proof") + " después del build. Comprobá estos cinco puntos:")
p("1) Aparece <b>See what the code reads.</b><br/>2) El video se reproduce completo, con audio y subtítulos.<br/>3) Abren <b>Market replay PDF</b>, <b>Fictional example PDF</b> y el JSON.<br/>4) Desde " + link("/launchpads", SITE + "/launchpads") + " y " + link("/launchpads/", SITE + "/launchpads/") + " podés volver a las pruebas históricas.<br/>5) En la portada, abrí <b>see the example case</b> (o tecla <b>e</b>) y exportá el PDF con <b>x</b>.")
box("<b>Lo que debe mostrar:</b> el caso interactivo es ficticio. El estudio y los cuatro mercados son registros reales, fechados. La API para investigar tokens nuevos todavía no está alojada. Esa distinción forma parte de la entrega.")
p("5. Publicá el MP4 en una plataforma admitida", "h")
p("El formulario exige <b>YouTube, Loom o X</b>. El archivo MP4 del sitio no reemplaza ese enlace. La opción más simple es YouTube como <b>No listado</b>.")
p("1) " + link("Descargá el MP4 listo", VIDEO) + ". Archivo: <b>walkthrough.mp4</b>, 28 segundos.<br/>2) Entrá a " + link("YouTube Studio", "https://studio.youtube.com") + " con tu cuenta.<br/>3) <b>Crear → Subir videos → Seleccionar archivos</b>; elegí ese MP4.<br/>4) Pegá el título y descripción de abajo. Completá la audiencia y los campos que YouTube te pida.<br/>5) En visibilidad, elegí <b>No listado</b> o <b>Público</b>; guardá y esperá el procesamiento.<br/>6) Copiá el enlace y abrilo sin iniciar sesión. Tiene que reproducirse sin pedir permiso.")
p("Título para copiar", "h")
box("Sniffer | Long Tail hackathon | Evidence-backed Solana research")
p("Descripción para copiar", "h")
box("Sniffer connects Solana launch data with CoinGecko market history. This 28-second demo shows a dated four-hour study and four independent market replays. The interactive example case is fictional.<br/><br/>Demo: https://sniffer.mmrzz.com/#proof<br/>Code: https://github.com/MzzuMrz/sniffer<br/>Data by Coingecko API. On-chain data provided by GeckoTerminal. Solana data read through Helius.")

page(3, "Completá el formulario")
p("6. Elegí el track y pegá las respuestas", "field")
p("Entrá a " + link("Long Tail en Superteam Earn", EVENT) + ", iniciá sesión y elegí <b>Analytics, Data &amp; Media</b>. Abrí la opción de enviar tu proyecto. Las respuestas van en inglés para los jueces.")
p("Public GitHub repository", "field")
box("https://github.com/MzzuMrz/sniffer")
p("Demo video, up to 3 minutes", "field")
box("<b>COMPLETÁS VOS:</b> pegá el enlace público o no listado de YouTube, Loom o X que comprobaste en el paso 5.")
p("Project name and one-line pitch", "field")
box("Sniffer - Evidence-backed Solana token research that connects onchain launches and creator activity with CoinGecko market histories.")
p("What role does Coingecko API play in your project?", "field")
box("CoinGecko's onchain API supplies pool data, price and volume histories, young-pool discovery and graduation status. Sniffer uses these to calculate peaks, activity and launch-survival measures, with source links and read dates. The submission includes a dated study snapshot and a reproducible offline replay. The public site labels these historical results separately from its fictional interactive example; the live API is not hosted there.")
p("How does your project use Solana?", "field")
box("Sniffer reads Solana through Helius to identify token launches, creator wallets, transfers and mint supply. Its pump.fun census includes launches that never traded. It combines that chain evidence with CoinGecko market histories to study what happened after launch. The product is read-only: it does not execute trades or give buy/sell verdicts.")
p("Team members' X handles", "field")
box("<b>COMPLETÁS VOS:</b> escribí los @handles reales de quienes integran el equipo. No envíes este texto de ejemplo.")
p("Any feedback on building with Coingecko API? es opcional. Podés dejarlo vacío o agregar tu experiencia real.", "small")

page(4, "Revisá y enviá")
p("7. Antes de tocar Submit", "h")
p("Revisá uno por uno:")
for item in [
    "El PR #5 está mergeado y el sitio muestra la nueva sección de pruebas.",
    "El repositorio abre sin iniciar sesión y contiene el trabajo de la entrega.",
    "El video abre sin iniciar sesión, dura 28 segundos y está en YouTube, Loom o X.",
    "Pegaste tus enlaces y los handles reales; no quedan textos de ejemplo.",
    "El track seleccionado es Analytics, Data & Media.",
    "Los textos distinguen resultados históricos, demo ficticia y API sin hosting.",
]:
    p("[   ] " + escape(item))
p("8. Enviá y guardá la confirmación", "h")
p("Tocá <b>Submit</b> cuando todo esté completo. Esperá la confirmación del sitio. Guardá el enlace de la entrega y una captura o el correo de confirmación. Volvé a abrir la entrega para comprobar que quedaron los enlaces correctos.")
box("<b>No cuenta como enviada</b> por tener el código mergeado, el video publicado o el formulario abierto. El último paso es confirmar el envío en Superteam Earn.")
p("Si algo se traba", "h")
p("<b>El sitio sigue igual:</b> verificá que Cloudflare construyó el commit nuevo de main; probá una ventana privada. Si el build falló, abrí su log.<br/><b>El video pide permiso:</b> cambiá la visibilidad y volvé a probar sin sesión.<br/><b>No aparece Submit:</b> revisá sesión, perfil, track y campos obligatorios. Si sigue sin aparecer, usá el soporte del evento.<br/><b>Te falta un handle:</b> pedíselo a esa persona; no lo inventes.")
p("Fuentes y fecha de esta guía", "h")
p("Revisada el <b>12 de diciembre de 2026</b>. El formulario oficial indica cierre el 15/12/2026 a las 23:59:59 UTC; se muestra 20:59 en Argentina para que no dependas del último segundo.", "small")
for label, url in [
    ("Evento, track y requisitos del formulario", EVENT),
    ("Builder kit: uso de Solana y atribución", "https://faint-thicket-5vqq.here.now/index.html"),
    ("YouTube: cómo subir un video", "https://support.google.com/youtube/answer/57407?co=GENIE.Platform%3DDesktop&hl=es"),
    ("GitHub: cambiar un PR de Draft a Ready for review", "https://docs.github.com/en/pull-requests/how-tos/create-pull-requests/changing-the-stage-of-a-pull-request"),
]:
    p(link(label, url), "small")


def footer(canvas, doc):
    canvas.setStrokeColor(colors.HexColor("#dce5e3"))
    canvas.line(52, 43, A4[0] - 52, 43)
    canvas.setFont("Helvetica", 8)
    canvas.setFillColor(MUTED)
    canvas.drawString(52, 29, "Sniffer / guía de entrega / 12 dic 2026")
    canvas.drawRightString(A4[0] - 52, 29, f"{doc.page} / 4")


SimpleDocTemplate(str(DEST), pagesize=A4, rightMargin=52, leftMargin=52, topMargin=45,
                  bottomMargin=57, title="Sniffer - guía de entrega de la hackatón",
                  author="Sniffer", subject="Pasos manuales para aprobar, publicar y enviar la entrega").build(
                      story, onFirstPage=footer, onLaterPages=footer)
output = ROOT / "output/pdf/sniffer-guia-historica-2026-12-12.pdf"
output.parent.mkdir(parents=True, exist_ok=True)
copyfile(DEST, output)
print(output)
