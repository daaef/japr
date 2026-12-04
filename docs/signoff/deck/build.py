"""Builds the owner sign-off deck from docs/signoff/deck-shots. Run: python3 build.py"""
from pathlib import Path
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from PIL import Image

HERE = Path(__file__).parent
SHOTS = HERE.parent / "deck-shots"
TMP = HERE / "_jpg"; TMP.mkdir(exist_ok=True)
MAROON, INK, GREY = RGBColor(0x7A, 0x2A, 0x1E), RGBColor(0x2B, 0x1A, 0x14), RGBColor(0x6B, 0x5E, 0x58)

prs = Presentation(); prs.slide_width, prs.slide_height = Inches(13.333), Inches(7.5)
BLANK = prs.slide_layouts[6]

def text(slide, x, y, w, h, lines, size=18, color=INK, bold_first=False):
    tf = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h)).text_frame
    tf.word_wrap = True
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = line; p.font.size = Pt(size); p.font.color.rgb = color
        p.font.bold = bold_first and i == 0; p.space_after = Pt(8)

def header(slide, title, kicker=None):
    bar = slide.shapes.add_shape(1, 0, 0, prs.slide_width, Inches(0.12)); bar.fill.solid()
    bar.fill.fore_color.rgb = MAROON; bar.line.fill.background()
    if kicker: text(slide, 0.5, 0.3, 12, 0.4, [kicker.upper()], 12, MAROON)
    text(slide, 0.5, 0.6, 12.3, 0.8, [title], 30, INK, True)

def bullets(title, items, kicker=None):
    s = prs.slides.add_slide(BLANK); header(s, title, kicker)
    text(s, 0.7, 1.6, 12, 5.5, ["•  " + i for i in items], 20)

def shot(name, title, kicker, notes):
    s = prs.slides.add_slide(BLANK); header(s, title, kicker)
    jpg = TMP / (name + ".jpg")
    Image.open(SHOTS / (name + ".png")).convert("RGB").save(jpg, quality=80)
    s.shapes.add_picture(str(jpg), Inches(0.5), Inches(1.55), width=Inches(8.6))
    text(s, 9.4, 1.6, 3.5, 5.5, notes, 16, GREY)

# 1 Title
s = prs.slides.add_slide(BLANK)
text(s, 0.8, 2.4, 11.5, 1.2, ["JAPR online journal platform"], 44, MAROON, True)
text(s, 0.8, 3.6, 11.5, 1.5, ["Sign-off review for the owners  ·  4 December 2026",
     "Live at japr.vercel.app"], 22, GREY)

bullets("What the platform does", [
    "Authors submit manuscripts online and follow each step of their submission.",
    "Reviewers accept or decline invitations and score and comment on manuscripts.",
    "Editors invite reviewers, read the reviews and record the decision.",
    "The copy desk prepares approved manuscripts and publishes them.",
    "Readers browse and filter published articles by subject, region and country.",
    "The administrator manages people, roles, subject categories and site settings."], "Overview")

bullets("The journey of a manuscript", [
    "1. Author submits, after accepting the copyright terms.",
    "2. Managing editor invites up to 3 reviewers.",
    "3. 'Under peer review' starts as soon as a reviewer accepts.",
    "4. Reviewers send scores, comments and a recommendation.",
    "5. With at least 2 completed reviews the editor approves, asks for a revision, or declines.",
    "6. A revision returns the manuscript to the editor's desk.",
    "7. The copy desk marks the approved manuscript as published, and it appears to the public."], "Workflow")

shot("01-home", "Public home page", "Readers", ["What any visitor sees first.", "Only published articles are shown to the public."])
shot("02-journals-filter", "Browse and filter articles", "Readers", ["Filter by subject and by region and country.", "African regions are listed first, as agreed in the owners' meeting."])
shot("03-article", "A published article", "Readers", ["Title, abstract and journal details for each published article."])
shot("04-author-dashboard", "Author dashboard", "Authors", ["Each submission with its current step.", "Authors see only their own manuscripts."])
shot("05-submit-form", "Submitting a manuscript", "Authors", ["Subject classification and file upload.", "Copyright notice must be accepted; the date of acceptance is recorded.", "The form says what is still needed before it can be sent."])
shot("06-author-submission", "Following a submission", "Authors", ["The editor's decision and note are shown to the author.", "Reviewers stay anonymous to the author."])
shot("07-reviewer-dashboard", "Reviewer dashboard", "Reviewers", ["Manuscripts assigned to the reviewer and their progress."])
shot("08-reviewer-review", "Reviewing a manuscript", "Reviewers", ["Accept or decline the invitation.", "Score the manuscript, write comments and recommend a decision."])
shot("09-editor-dashboard", "Managing editor dashboard", "Editors", ["Queues of manuscripts waiting for action.", "One staff dashboard for all editors; each person sees what their role allows."])
shot("10-editor-manuscript", "Handling a manuscript", "Editors", ["Choose reviewers from a ranked list.", "Approve, request revisions or decline once enough reviews are in."])
shot("11-eic-dashboard", "Editor-in-chief dashboard", "Editors", ["Same staff dashboard, showing the editor-in-chief's queues."])
shot("12-copydesk-dashboard", "Copy desk dashboard", "Copy desk", ["Can act as a managing editor, as agreed in the meeting.", "Can manage people, but can never grant the administrator role."])
shot("13-copydesk-publish", "Publishing", "Copy desk", ["Approved manuscripts wait here.", "'Mark Published' makes the article public, after a confirmation."])
shot("14-admin-dashboard", "Administrator dashboard", "Administration", ["Site overview with People, Site and Settings sections."])
shot("15-admin-users", "People", "Administration", ["All accounts with their roles in plain names."])
shot("17-admin-user-detail", "One person's account", "Administration", ["Edit details, activate or deactivate, add or remove roles.", "Only an administrator can grant or remove the administrator role."])
shot("16-admin-roles", "Roles and permissions", "Administration", ["What each role may do is set here and takes effect on the next click."])
shot("18-settings-profile", "Academic profile", "Everyone", ["Academic degree and specialization chosen from common academic lists, with free entry allowed."])

bullets("What was checked and fixed this week", [
    "Each role's pages, buttons and permissions were reviewed and tested on the live site.",
    "Unpublished manuscripts are no longer visible to the public.",
    "Reviewers see only their own requests; editors' private notes stay private.",
    "Only an administrator can create or change another administrator; the last one cannot be removed.",
    "Approval needs at least 2 completed reviews; at most 3 reviewers per round.",
    "Copyright acceptance, plain role names, confirmations before final actions.",
    "A failed email no longer stops an editor's action from being saved."], "Sign-off")

bullets("Still open, planned next", [
    "Manuscript files are stored with public web links; to be made private.",
    "The document preview is blank on some screens; permission names on the Roles page need plain wording.",
    "Changing an email address does not ask for confirmation yet.",
    "The welcome email still includes a temporary password.",
    "Rare cases where two people act at the same moment need extra protection."], "Known gaps")

bullets("Questions for the owners", [
    "Should authors see each reviewer's scores (anonymously), or only the decision?",
    "Should new users choose their role when they register?",
    "What exactly does the book review editor do?",
    "Who should receive the editor 'ping' messages?"], "Decisions needed")

out = HERE / "JAPR-Owner-Signoff.pptx"; prs.save(out); print(out, out.stat().st_size)
