#!/usr/bin/env python3
"""
Generate concise, structured, zero-fluff TOEIC Part 2 trap explanations (`explanation_vi`)
from existing transcript/options/correct_answer data in PostgreSQL.

Format (designed for instant scanning & ReviewPage wrong-choice highlighting):
  Dạng câu: <Loại câu hỏi>
  ✓ (<correct>): <Lý do đúng ngắn gọn>
  ✕ (<wrong1>): <Bẫy / lý do loại ngắn gọn>
  ✕ (<wrong2>): <Bẫy / lý do loại ngắn gọn>

Usage:
  python generate_part2_explanations.py --dry-run --sample 30
  python generate_part2_explanations.py --apply
"""

import argparse
import json
import os
import re
import sys
from typing import Dict, List, Optional, Tuple

import paramiko

SSH_HOST = os.environ.get("VPS_HOST", "")
SSH_USER = os.environ.get("VPS_USER", "root")
SSH_PASS = os.environ.get("VPS_PASS", "")

STOPWORDS = {
    "a", "an", "the", "is", "am", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "done", "have", "has", "had", "will", "would", "shall",
    "should", "can", "could", "may", "might", "must", "to", "of", "in", "on",
    "at", "for", "from", "with", "about", "into", "over", "after", "before",
    "between", "under", "around", "through", "during", "this", "that", "these",
    "those", "there", "here", "where", "when", "what", "which", "who", "whom",
    "whose", "why", "how", "and", "but", "or", "so", "if", "then", "than",
    "as", "by", "up", "out", "off", "down", "not", "no", "yes", "yeah", "okay",
    "ok", "well", "just", "very", "really", "too", "also", "already", "still",
    "yet", "only", "more", "most", "some", "any", "all", "many", "much", "few",
    "each", "every", "other", "another", "such", "own", "same", "both", "either",
    "neither", "you", "your", "yours", "we", "our", "ours", "they", "them",
    "their", "theirs", "he", "him", "his", "she", "her", "hers", "it", "its",
    "me", "my", "mine", "us", "one", "two", "three", "going", "went", "gone",
    "get", "got", "getting", "make", "made", "take", "took", "taken", "give",
    "gave", "given", "come", "came", "know", "knew", "known", "think", "thought",
    "want", "need", "like", "look", "see", "saw", "seen", "say", "said", "tell",
    "told", "ask", "asked", "let", "put", "keep", "kept", "find", "found",
    "use", "used", "using", "try", "tried", "seem", "able", "sure", "actually",
    "probably", "maybe", "please", "thanks", "thank", "sorry", "excuse", "hello",
    "didn", "doesn", "don", "isn", "aren", "wasn", "weren", "haven", "hasn",
    "won", "wouldn", "couldn", "shouldn", "can't", "isn't", "aren't", "don't",
    "doesn't", "didn't", "won't", "wouldn't", "couldn't", "shouldn't", "haven't",
    "hasn't", "wasn't", "weren't", "i'm", "i'll", "i've", "i'd", "it's", "that's",
    "there's", "here's", "we're", "we'll", "we've", "they're", "they'll", "you're",
    "you'll", "you've", "he's", "she's", "what's", "where's", "when's", "who's",
    "how's", "let's", "right", "good", "great", "nice", "fine", "best", "better",
    "new", "old", "big", "small", "long", "short", "high", "low", "last", "next",
    "first", "second", "third", "today", "tomorrow", "yesterday", "now", "soon",
    "later", "early", "late", "ago", "always", "never", "often", "usually",
    "sometimes", "thing", "things", "something", "anything", "nothing", "everything",
    "someone", "anyone", "everyone", "nobody", "people", "person", "time", "times",
    "year", "years", "month", "months", "week", "weeks", "day", "days", "hour",
    "hours", "minute", "minutes", "way", "back", "still", "because", "since",
    "while", "until", "unless", "whether", "though", "although",
}

# Known irregular word-family pairs & classic TOEIC homophone/near-homophone pairs
IRREGULAR_FAMILIES: List[set] = [
    {"break", "broke", "broken", "breaks", "breaking"},
    {"fly", "flew", "flown", "flight", "flights", "flying"},
    {"buy", "bought", "buyer", "buying"},
    {"write", "wrote", "written", "writer", "writing", "right", "rights"},
    {"drive", "drove", "driven", "driver", "driving"},
    {"speak", "spoke", "spoken", "speaker", "speech", "speaking"},
    {"choose", "chose", "chosen", "choice", "choices"},
    {"send", "sent", "sender", "sending"},
    {"build", "built", "building", "builder"},
    {"sell", "sold", "sale", "sales", "seller"},
    {"pay", "paid", "payment", "payments", "payable"},
    {"meet", "met", "meeting", "meetings", "meat"},
    {"leave", "left", "leaving", "leaves"},
    {"wear", "wore", "worn", "wearing", "where", "ware", "warehouse"},
    {"read", "reading", "reader", "red", "ready"},
    {"hear", "heard", "hearing", "here"},
    {"know", "knew", "known", "knowledge", "no"},
    {"wait", "waited", "waiting", "weight"},
    {"week", "weekly", "weak"},
    {"mail", "mailed", "mailing", "male"},
    {"check", "checked", "checking", "cheque"},
    {"board", "boarding", "bored", "broad"},
    {"suite", "suites", "sweet", "suit", "suits"},
    {"fare", "fares", "fair"},
    {"hire", "hired", "hiring", "higher"},
    {"loan", "loans", "alone", "lone"},
    {"seat", "seats", "seated", "sit", "site", "sites", "sight"},
    {"hour", "hours", "our", "ours"},
    {"floor", "floors", "flour", "flower", "flowers"},
    {"course", "courses", "coarse"},
    {"plain", "plane", "planes", "plan", "plans", "planned", "planning"},
    {"piece", "pieces", "peace"},
    {"principal", "principle", "principles"},
    {"stationary", "stationery"},
    {"dessert", "desert"},
    {"client", "clients", "climb"},
    {"coffee", "copy", "copies", "copied", "copier"},
    {"menu", "manual", "manuals"},
    {"charge", "charged", "change", "changed"},
    {"staff", "stuff"},
    {"raise", "raised", "race", "rays"},
    {"price", "prices", "prize", "prizes"},
    {"ship", "shipped", "shipping", "shipment", "shop", "shopping"},
    {"pack", "packed", "packing", "package", "park", "parked", "parking"},
    {"work", "worked", "working", "walk", "walked", "walking"},
    {"cost", "costs", "coast", "cast"},
    {"track", "tracks", "truck", "trucks"},
    {"desk", "disk", "disc"},
    {"glass", "glasses", "class", "classes"},
    {"bill", "bills", "build", "built"},
    {"file", "files", "filed", "fill", "filled", "flight", "fine"},
    {"live", "lived", "living", "leave", "left", "life"},
    {"order", "ordered", "orders", "older"},
    {"store", "stores", "story", "stories", "storage"},
    {"train", "trains", "training", "trainer", "trainee", "terrain"},
    {"book", "books", "booked", "booking", "look", "box"},
    {"line", "lines", "lion", "loan", "fine"},
    {"sign", "signed", "signing", "signature", "assign", "assigned", "assignment", "design", "designed", "resign"},
    {"review", "reviewed", "reviewing", "view", "views", "interview", "preview"},
    {"press", "pressed", "express", "impress"},
    {"port", "report", "reports", "airport", "import", "export", "support", "transport"},
    {"part", "parts", "department", "apartment", "party", "partner", "depart", "departure"},
    {"form", "forms", "inform", "information", "perform", "performance", "uniform", "confirm"},
    {"cover", "covered", "coverage", "discover", "recover"},
    {"serve", "served", "service", "reserve", "reserved", "reservation", "deserve", "observe"},
    {"close", "closed", "closing", "clothes", "clothing", "closet"},
    {"loose", "lose", "lost", "loss"},
    {"pass", "passed", "past", "passenger", "passport"},
    {"accept", "accepted", "except"},
    {"affect", "effect", "effective"},
    {"advise", "advice", "device"},
    {"quiet", "quite", "quit"},
    {"weather", "whether"},
    {"break", "brake", "brakes", "bake", "bakery"},
    {"tire", "tires", "tired", "retire", "retired", "attire"},
    {"check", "chef", "chief"},
    {"present", "presents", "presentation", "represent", "representative"},
    {"attend", "attended", "attendance", "attendee", "attention", "intend"},
    {"deliver", "delivered", "delivery", "driver"},
    {"register", "registered", "registration", "cashier"},
    {"produce", "produced", "product", "products", "production", "productive"},
    {"manage", "managed", "manager", "management"},
    {"employ", "employed", "employee", "employees", "employer", "employment"},
    {"apply", "applied", "applicant", "application"},
    {"approve", "approved", "approval"},
    {"arrive", "arrived", "arrival"},
    {"cancel", "canceled", "cancelled", "cancellation"},
    {"schedule", "scheduled", "reschedule", "rescheduled"},
    {"organize", "organized", "organization", "organizer"},
    {"prepare", "prepared", "preparation"},
    {"decide", "decided", "decision"},
    {"discuss", "discussed", "discussion"},
    {"invite", "invited", "invitation"},
    {"inspect", "inspected", "inspection", "inspector"},
    {"install", "installed", "installation"},
    {"maintain", "maintained", "maintenance"},
    {"operate", "operated", "operation", "operator"},
    {"promote", "promoted", "promotion"},
    {"publish", "published", "publication", "publisher"},
    {"purchase", "purchased", "purchasing"},
    {"receive", "received", "receipt", "reception", "receptionist"},
    {"recommend", "recommended", "recommendation"},
    {"renovate", "renovated", "renovation"},
    {"repair", "repaired", "repairs", "prepare"},
    {"replace", "replaced", "replacement"},
    {"require", "required", "requirement"},
    {"submit", "submitted", "submission"},
    {"subscribe", "subscribed", "subscription", "subscriber"},
    {"supply", "supplies", "supplier"},
    {"transfer", "transferred", "transport", "transportation"},
    {"travel", "traveled", "traveling", "traveler"},
    {"visit", "visited", "visitor", "visitors"},
    {"confirm", "confirmed", "confirmation", "conference"},
    {"contract", "contracts", "contractor", "contact", "contacts", "contacted"},
    {"exhibit", "exhibition", "exit"},
    {"budget", "bucket"},
    {"draft", "craft", "graph"},
    {"fee", "fees", "free"},
    {"lock", "locked", "clock", "block", "luck"},
    {"hall", "all", "call", "fall", "mall", "wall"},
    {"coat", "code", "cold", "quote"},
    {"note", "notes", "notice", "noticed"},
    {"band", "bank", "brand", "branch"},
    {"chair", "share", "shared", "chart", "charge"},
    {"clean", "clear", "client", "clinic"},
    {"light", "lights", "flight", "night", "right", "write", "late"},
    {"room", "rooms", "broom", "boom"},
    {"tour", "tours", "tower", "hour", "door"},
    {"tax", "taxes", "taxi", "task", "tasks", "fax"},
    {"list", "listen", "last", "least"},
    {"cash", "catch", "crash", "case"},
    {"cart", "card", "car", "care", "chart", "part"},
    {"print", "printed", "printer", "printing", "sprint"},
    {"plant", "plants", "plan", "plans", "planet", "plate"},
    {"post", "posted", "poster", "postage", "postpone", "cost"},
    {"rent", "rented", "rental", "recent", "sent"},
    {"seat", "sheet", "sheets", "set", "shirt", "short"},
    {"show", "showed", "shown", "shower", "shoe", "shoes", "shop", "slow"},
    {"stand", "standard", "stamp", "stamps", "staff", "start"},
    {"step", "steps", "stop", "stopped", "store", "staff"},
    {"test", "text", "desk", "rest", "west", "best"},
    {"ticket", "tickets", "thick", "pick"},
    {"trip", "trips", "tip", "tips", "strip"},
    {"turn", "turned", "return", "returned", "term", "terms", "ton"},
    {"watch", "watched", "wash", "washed", "water"},
    {"win", "won", "wind", "window", "winter", "wine"},
    {"wood", "wooden", "would", "wool", "word"},
    {"yard", "card", "hard", "guard"},
    {"artist", "artists", "art", "arts", "article", "articles"},
    {"committee", "tea", "coffee"},
    {"box", "boxes", "book", "books"},
    {"tax", "taxes", "taxi", "taxis", "task", "tasks"},
    {"bus", "buses", "business", "busy"},
    {"job", "jobs", "jog", "shop"},
    {"car", "cars", "card", "cards", "cart", "care"},
    {"key", "keys", "keep", "keyboard"},
    {"pen", "pens", "open", "opened", "pending"},
    {"map", "maps", "nap", "cap", "tap"},
    {"bag", "bags", "back", "bank", "badge"},
    {"cup", "cups", "copy", "copies", "cut"},
    {"fan", "fans", "van", "plan", "phone"},
    {"bar", "bars", "barn", "bark", "car"},
    {"day", "days", "date", "dates", "delay", "data"},
    {"pay", "paid", "page", "pages", "paper", "play"},
    {"play", "plays", "player", "place", "plan", "plane", "plate", "display"},
    {"call", "called", "cold", "hall", "mall", "wall"},
    {"read", "reads", "ready", "red", "lead", "leader"},
    {"ship", "ships", "sheet", "sheets", "shift", "shop", "shirt"},
    {"menu", "manual", "many", "money", "minute"},
    {"price", "prices", "prize", "press", "print", "practice"},
    {"store", "stores", "floor", "door", "more", "score", "story"},
    {"chair", "chairs", "share", "shared", "chart", "charge", "check"},
    {"paint", "painted", "painting", "painter", "patient", "plant", "print"},
    {"cook", "cooked", "book", "booked", "look", "clock"},
    {"road", "roads", "load", "loaded", "code", "coat", "cold"},
    {"send", "sent", "cent", "cents", "rent", "tent", "center"},
    {"clean", "cleaned", "cleaner", "clear", "client", "clinic"},
    {"free", "fee", "fees", "three", "tree", "agree"},
    {"wear", "wore", "worn", "weather", "where", "wire", "water"},
    {"watch", "watched", "wash", "washed", "match", "catch", "patch"},
    {"month", "monthly", "money", "monday"},
    {"lunch", "launch", "launched", "branch", "bench"},
    {"budget", "bucket", "badge", "bridge"},
    {"file", "files", "fill", "filled", "film", "field", "final"},
    {"note", "notes", "notice", "noticed", "vote", "boat", "coat"},
    {"lease", "leased", "least", "list", "release", "please"},
    {"rate", "rates", "late", "date", "gate", "plate", "wait"},
    {"site", "sites", "sight", "seat", "seats", "side", "size", "sign"},
    {"hire", "hired", "higher", "fire", "wire", "tire"},
    {"wire", "wired", "wide", "white", "write", "wear"},
    {"guest", "guests", "guess", "desk", "test", "west", "best"},
    {"team", "teams", "time", "theme", "item", "steam"},
    {"park", "parked", "parking", "part", "parts", "pack", "dark", "mark"},
    {"draft", "craft", "graph", "staff", "drive"},
    {"hall", "haul", "hold", "hotel", "whole", "call"},
    {"train", "trained", "training", "drain", "rain", "chain", "plane"},
    {"check", "checked", "cheque", "chef", "chief", "chair", "change"},
    {"suite", "suites", "sweet", "suit", "suits", "seat", "street"},
    {"stock", "stocks", "stop", "stopped", "store", "clock", "block", "lock"},
    {"supply", "supplies", "supplier", "apply", "reply"},
    {"model", "models", "modern", "motel", "metal", "modal"},
    {"client", "clients", "climate", "climb", "clean", "clinic"},
    {"office", "offices", "officer", "official", "offer", "offered"},
    {"market", "markets", "marketing", "marker", "march"},
    {"design", "designed", "designer", "sign", "signed", "assign", "resign"},
    {"finance", "financial", "final", "finalize", "fine", "find"},
    {"account", "accounts", "accountant", "accounting", "count", "discount"},
    {"attend", "attended", "attendee", "attendance", "attention", "tend"},
    {"project", "projects", "projector", "protect", "product"},
    {"produce", "product", "products", "production", "producer", "introduce"},
    {"inform", "information", "form", "forms", "perform", "uniform", "confirm"},
    {"reserve", "reserved", "reservation", "serve", "service", "observe", "deserve"},
    {"present", "presents", "presentation", "president", "represent", "representative"},
    {"inspect", "inspected", "inspection", "inspector", "expect", "expected", "respect"},
    {"export", "exports", "import", "report", "support", "airport", "transport", "passport"},
    {"depart", "departure", "department", "apartment", "part", "party", "partner"},
    {"contract", "contracts", "contractor", "contact", "contacts", "compact"},
    {"receipt", "receipts", "receive", "received", "reception", "receptionist", "recipe"},
    {"invoice", "invoices", "voice", "choice", "advice", "device"},
    {"refund", "refunds", "fund", "funds", "funding", "found"},
    {"resume", "resumes", "resumed", "assume", "consume"},
    {"retire", "retired", "retirement", "tire", "tired", "attire", "entire"},
    {"manual", "manuals", "annual", "menu"},
    {"sample", "samples", "simple", "example", "assemble"},
    {"cancel", "canceled", "cancelled", "council", "counsel", "pencil"},
    {"career", "carrier", "courier", "care", "car"},
    {"salary", "celery", "gallery", "summary"},
    {"bakery", "bake", "baked", "break", "brake", "bank"},
    {"letter", "letters", "later", "better", "leather", "weather"},
    {"policy", "policies", "police", "polish", "politics"},
    {"profit", "profits", "profile", "provide", "project"},
    {"branch", "branches", "brand", "bank", "bench", "lunch"},
    {"booth", "booths", "book", "both", "boot", "roof"},
    {"exhibit", "exhibition", "exit", "exist"},
    {"journal", "journey", "general", "january"},
    {"patient", "patients", "payment", "paint", "patent"},
    {"poster", "posters", "post", "postage", "postpone", "postal"},
    {"printer", "printers", "print", "printed", "printing", "painter"},
    {"plumber", "plumbing", "number", "lumber", "member"},
    {"weather", "whether", "leather", "feather", "sweater", "together"},
    {"cater", "catering", "caterer", "center", "later", "letter"},
]

# High-precision TOEIC semantic-association clusters (topic distractor traps)
TOPIC_CLUSTERS: List[set] = [
    {"flower", "flowers", "floral", "florist", "rose", "roses", "bouquet", "vase", "garden", "bloom"},
    {"phone", "cellphone", "smartphone", "call", "dial", "voicemail", "ringtone", "charger", "battery", "number"},
    {"flight", "airline", "airplane", "plane", "airport", "boarding", "luggage", "baggage", "suitcase", "pilot", "runway", "terminal", "gate"},
    {"train", "subway", "station", "platform", "rail", "commuter", "bus", "taxi", "cab", "ferry", "fare", "ticket"},
    {"coffee", "tea", "cafe", "espresso", "latte", "mug", "cup", "sugar", "cream", "beverage", "drink"},
    {"restaurant", "dinner", "lunch", "breakfast", "menu", "waiter", "chef", "dish", "meal", "appetizer", "dessert", "salad", "soup", "pizza", "sandwich", "bakery", "catering", "caterer"},
    {"hotel", "motel", "room", "suite", "lobby", "concierge", "checkin", "checkout", "reservation", "guest", "bellhop"},
    {"sale", "sales", "discount", "coupon", "price", "bargain", "deal", "deals", "cashier", "checkout", "receipt", "refund", "credit", "cash", "store", "shop", "merchandise", "customer"},
    {"theater", "theatre", "play", "concert", "show", "stage", "actor", "actress", "audition", "audience", "intermission", "orchestra", "symphony", "ticket", "cinema", "movie", "film", "ballet", "opera"},
    {"music", "band", "singer", "album", "song", "guitar", "piano", "violin", "concert", "musician", "choir"},
    {"museum", "gallery", "painting", "sculpture", "exhibit", "exhibition", "portrait", "artist", "artwork", "canvas"},
    {"library", "book", "books", "novel", "author", "magazine", "newspaper", "journal", "article", "chapter", "publisher", "publish", "edition", "read", "reader", "shelf", "bookstore"},
    {"hospital", "clinic", "doctor", "nurse", "patient", "dentist", "pharmacy", "medicine", "prescription", "appointment", "checkup", "surgery", "dental"},
    {"shirt", "pants", "trousers", "dress", "jacket", "coat", "sweater", "suit", "shoes", "boots", "hat", "scarf", "gloves", "fabric", "cotton", "wool", "tailor", "laundry", "clothes", "clothing", "attire", "uniform"},
    {"car", "vehicle", "truck", "van", "garage", "mechanic", "engine", "tire", "brake", "gas", "fuel", "parking", "driver", "highway", "traffic", "license", "rental"},
    {"computer", "laptop", "desktop", "monitor", "screen", "keyboard", "mouse", "printer", "scanner", "software", "hardware", "password", "login", "network", "server", "wifi", "internet", "website", "database", "file", "folder", "backup", "download", "upload"},
    {"mail", "letter", "envelope", "package", "parcel", "stamp", "postage", "courier", "delivery", "shipment", "shipping", "freight", "warehouse", "box", "boxes", "crate", "pallet", "cargo"},
    {"bank", "account", "loan", "mortgage", "deposit", "withdraw", "check", "cheque", "currency", "teller", "atm", "interest", "credit", "debit", "balance"},
    {"apartment", "house", "condo", "rent", "lease", "landlord", "tenant", "realtor", "bedroom", "kitchen", "bathroom", "balcony", "furniture", "sofa", "couch", "carpet", "curtain"},
    {"weather", "rain", "rainy", "snow", "storm", "wind", "sunny", "cloudy", "umbrella", "raincoat", "forecast", "temperature", "degrees", "humid"},
    {"sport", "sports", "team", "coach", "stadium", "game", "match", "tournament", "championship", "score", "goal", "win", "won", "trophy", "gym", "fitness", "workout", "yoga", "swimming", "pool", "tennis", "golf", "basketball", "soccer"},
    {"interview", "resume", "applicant", "candidate", "hire", "hiring", "recruit", "position", "vacancy", "intern", "internship", "salary", "promotion", "resign", "retire"},
    {"invoice", "bill", "budget", "expense", "receipt", "tax", "audit", "payroll", "accounting", "accountant", "finance", "revenue", "profit", "quarterly", "fiscal"},
    {"conference", "seminar", "workshop", "keynote", "speaker", "panel", "session", "attendee", "registration", "badge", "booth", "ballroom", "convention", "symposium", "agenda", "handout", "projector", "microphone", "podium"},
    {"construction", "renovation", "renovate", "architect", "blueprint", "contractor", "plumber", "electrician", "carpenter", "brick", "concrete", "roof", "elevator", "staircase", "hallway", "wiring", "pipe", "leak", "repair", "maintenance", "tools", "hammer", "paint"},
    {"farm", "farmer", "crop", "harvest", "organic", "vegetable", "fruit", "produce", "dairy", "bakery", "grocery", "supermarket", "aisle", "ingredient", "recipe"},
    {"laboratory", "lab", "research", "experiment", "scientist", "chemical", "sample", "microscope", "testing", "clinical", "formula", "patent"},
]

TOPIC_LOOKUP: Dict[str, List[set]] = {}
for cl in TOPIC_CLUSTERS:
    for w in cl:
        TOPIC_LOOKUP.setdefault(w, []).append(cl)

FAMILY_LOOKUP: Dict[str, List[set]] = {}
for fam in IRREGULAR_FAMILIES:
    for w in fam:
        FAMILY_LOOKUP.setdefault(w, []).append(fam)


def tokenize(text: str) -> List[str]:
    return re.findall(r"[a-z]+(?:'[a-z]+)?", (text or "").lower())


def content_words(text: str) -> List[str]:
    words = tokenize(text)
    out = []
    for w in words:
        base = w.split("'")[0]
        if len(base) >= 3 and w not in STOPWORDS and base not in STOPWORDS:
            out.append(base)
    return out


def simple_stem(word: str) -> str:
    w = word.lower()
    for suf in ("ation", "ition", "ment", "ness", "able", "ible", "ings", "ing", "ied", "ies", "ers", "est", "ful", "less", "ous", "ive", "ize", "ise", "ed", "er", "es", "ly", "al", "s"):
        min_len = 3 if suf in ("s", "es", "ed", "er") else 4
        if w.endswith(suf) and len(w) - len(suf) >= min_len:
            return w[:-len(suf)]
    return w


def edit_distance(a: str, b: str) -> int:
    if a == b:
        return 0
    if abs(len(a) - len(b)) > 2:
        return 99
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i] + [0] * len(b)
        for j, cb in enumerate(b, 1):
            cost = 0 if ca == cb else 1
            cur[j] = min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost)
        prev = cur
    return prev[-1]


def consonant_skeleton(w: str) -> str:
    # Normalize common phonetic equivalents
    s = w.lower()
    s = re.sub(r"ph", "f", s)
    s = re.sub(r"ck", "k", s)
    s = re.sub(r"c(?=[eiy])", "s", s)
    s = re.sub(r"c", "k", s)
    s = re.sub(r"qu", "k", s)
    s = re.sub(r"wr", "r", s)
    s = re.sub(r"kn", "n", s)
    s = re.sub(r"[aeiouy]+", "", s)
    # Collapse consecutive duplicates
    s = re.sub(r"(.)\1+", r"\1", s)
    return s


def find_word_traps(q_en: str, opt_en: str) -> Optional[Tuple[str, str, str]]:
    """
    Returns (trap_kind, q_word, opt_word) or None.
    trap_kind in {'repeat', 'family', 'sound'}.
    """
    q_words = content_words(q_en)
    o_words = content_words(opt_en)
    if not q_words or not o_words:
        return None

    # 1. Exact content-word repetition (len >= 4 to avoid trivial short words)
    q_set = {w for w in q_words if len(w) >= 4}
    for ow in o_words:
        if len(ow) >= 4 and ow in q_set:
            return ("repeat", ow, ow)

    # 2. Stem / word-family / explicit homophone dictionary
    for qw in q_words:
        qs = simple_stem(qw)
        qfams = FAMILY_LOOKUP.get(qw, [])
        for ow in o_words:
            if qw == ow:
                if len(qw) >= 3:
                    return ("repeat", qw, ow)
                continue
            # Explicit curated family / homophone
            for fam in qfams:
                if ow in fam:
                    if simple_stem(qw) == simple_stem(ow) and len(qs) >= 3:
                        return ("family", qw, ow)
                    return ("sound", qw, ow)
            # Same morphological stem (len >= 3 for plural/verb inflections)
            os_ = simple_stem(ow)
            if len(qs) >= 3 and qs == os_:
                return ("family", qw, ow)
            # Whole-word containment (e.g., review <-> view, artist <-> art)
            if len(qw) >= 3 and len(ow) >= 3:
                if (len(ow) >= 4 and ow in qw and len(qw) - len(ow) <= 4) or (len(qw) >= 4 and qw in ow and len(ow) - len(qw) <= 4):
                    return ("sound", qw, ow)

    # 3. Strict phonetic near-homophone check (high precision)
    for qw in q_words:
        if len(qw) < 4:
            continue
        qsk = consonant_skeleton(qw)
        for ow in o_words:
            if len(ow) < 4 or qw == ow:
                continue
            osk = consonant_skeleton(ow)
            dist = edit_distance(qw, ow)
            if dist <= 1 and len(qw) >= 4 and len(ow) >= 4:
                return ("sound", qw, ow)
            if dist == 2 and len(qw) >= 5 and len(ow) >= 5 and qw[0] == ow[0] and (qw[1] == ow[1] or qsk == osk):
                return ("sound", qw, ow)
            if len(qsk) >= 3 and qsk == osk and abs(len(qw) - len(ow)) <= 2 and qw[0] == ow[0]:
                return ("sound", qw, ow)

    # 4. Curated semantic-association trap (e.g., flower -> roses, flight -> bus/airport)
    for qw in q_words:
        qclusters = TOPIC_LOOKUP.get(qw, [])
        if not qclusters:
            continue
        for ow in o_words:
            if ow == qw:
                continue
            for cl in qclusters:
                if ow in cl:
                    return ("topic", qw, ow)

    return None


def classify_question(q_en: str) -> Tuple[str, str]:
    """Returns (q_type_code, Vietnamese short label)."""
    s = (q_en or "").strip()
    sl = s.lower()

    # Check if statement (no question mark)
    if not s.endswith("?"):
        return ("STATEMENT", "Câu trần thuật (Statement)")

    # Tag question
    if re.search(
        r",\s*(isn't|aren't|wasn't|weren't|don't|doesn't|didn't|won't|wouldn't|can't|couldn't|"
        r"shouldn't|haven't|hasn't|hadn't|is|are|was|were|do|does|did|will|would|can|could|should|have|has|right)\b[^,]*\?$",
        sl,
    ):
        return ("TAG", "Câu hỏi đuôi")

    # Suggestion patterns
    if re.match(r"^(why don't (we|you)|how about|what about|shall we|would you like to|let's)\b", sl):
        return ("SUGGESTION", "Câu đề nghị / Gợi ý")

    # Embedded Wh- question (Do you know where..., Could you tell me when...)
    if re.match(
        r"^(do you know|did you know|can you tell me|could you tell me|would you know|do you remember|"
        r"did you hear|have you heard|do you have any idea|could you let me know)\s+(where|when|who|what|which|why|how|if|whether)\b",
        sl,
    ):
        return ("EMBEDDED_WH", "Hỏi thông tin gián tiếp")

    # Choice question (A or B) — exclude common idioms
    cleaned_for_or = re.sub(
        r"\b(a day or two|one or two|two or three|three or four|more or less|sooner or later|something or other|whether\b.*\bor\b)\b",
        "",
        sl,
    )
    if re.search(r"\bor\b", cleaned_for_or) and not re.match(r"^(who|where|when|why|how)\b", sl):
        return ("CHOICE", "Câu hỏi lựa chọn (Or)")

    # Specific Wh- questions
    if re.match(r"^how often\b", sl):
        return ("HOW_OFTEN", "Hỏi tần suất (How often)")
    if re.match(r"^how long\b", sl):
        return ("HOW_LONG", "Hỏi thời lượng / độ dài (How long)")
    if re.match(r"^how much\b", sl):
        return ("HOW_MUCH", "Hỏi chi phí / số lượng (How much)")
    if re.match(r"^how many\b", sl):
        return ("HOW_MANY", "Hỏi số lượng (How many)")
    if re.match(r"^how far\b", sl):
        return ("HOW_FAR", "Hỏi khoảng cách (How far)")
    if re.match(r"^how soon\b", sl):
        return ("WHEN", "Hỏi thời điểm (How soon)")
    if re.match(r"^how come\b", sl):
        return ("WHY", "Hỏi lý do (How come)")
    if re.match(r"^how\b", sl):
        return ("HOW", "Hỏi cách thức / tình trạng (How)")

    if re.match(r"^what time\b", sl):
        return ("WHEN", "Hỏi thời gian (What time)")
    if re.match(r"^(who|who's|whom)\b", sl):
        return ("WHO", "Hỏi người (Who)")
    if re.match(r"^whose\b", sl):
        return ("WHO", "Hỏi sở hữu (Whose)")
    if re.match(r"^(where|where's)\b", sl):
        return ("WHERE", "Hỏi địa điểm (Where)")
    if re.match(r"^(when|when's)\b", sl):
        return ("WHEN", "Hỏi thời gian (When)")
    if re.match(r"^why\b", sl):
        return ("WHY", "Hỏi lý do (Why)")
    if re.match(r"^which\b", sl):
        return ("WHICH", "Hỏi lựa chọn (Which)")
    if re.match(r"^(what|what's)\b", sl):
        return ("WHAT", "Hỏi thông tin (What)")

    # Negative question
    if re.match(r"^(didn't|doesn't|don't|isn't|aren't|wasn't|weren't|haven't|hasn't|won't|wouldn't|can't|couldn't|shouldn't)\b", sl):
        return ("NEGATIVE", "Câu hỏi phủ định")

    # Polite Request / Offer
    if re.match(r"^(could you|would you|can you|will you|would you mind|do you mind|may i|can i|could i|would you like)\b", sl):
        return ("REQUEST", "Câu yêu cầu / Đề nghị")

    # General Yes/No
    if re.match(r"^(do|does|did|is|are|was|were|have|has|had|will|would|can|could|should|may|might|must)\b", sl):
        return ("YES_NO", "Câu hỏi Yes/No")

    return ("STATEMENT", "Câu trần thuật (Statement)")


PURE_WH_TYPES = {
    "WHO", "WHERE", "WHEN", "WHY", "HOW", "HOW_OFTEN", "HOW_LONG",
    "HOW_MUCH", "HOW_MANY", "HOW_FAR", "WHAT", "WHICH",
}

YES_NO_START_RE = re.compile(
    r"^(yes|yeah|yep|no|nope|not yet|of course|sure|definitely|certainly|actually,?\s*(no|yes))\b",
    re.I,
)

TIME_ANS_RE = re.compile(
    r"\b(\d{1,2}(:\d{2})?\s*(a\.?m\.?|p\.?m\.?|o'clock)|mondays?|tuesdays?|wednesdays?|thursdays?|fridays?|saturdays?|sundays?|"
    r"january|february|march|april|may|june|july|august|september|october|november|december|"
    r"yesterday|tomorrow|tonight|last (week|month|year|night)|next (week|month|year)|this (morning|afternoon|evening)|"
    r"at noon|at midnight|by (friday|monday|noon|five|three|two)|in (an hour|two days|a few minutes))\b",
    re.I,
)

FREQ_ANS_RE = re.compile(
    r"\b(every (day|week|month|year|morning|friday|monday|other)|once a|twice a|three times|daily|weekly|monthly|annually|rarely|usually|always)\b",
    re.I,
)

DURATION_ANS_RE = re.compile(
    r"\b(for (about |over |nearly )?(\d+|a|an|one|two|three|four|five|six|ten|several|a few) (minutes?|hours?|days?|weeks?|months?|years?)|"
    r"about (\d+|an|one|two|three) (hours?|minutes?|weeks?|months?|years?)|since (monday|tuesday|last|january|\d{4}))\b",
    re.I,
)

PLACE_ANS_RE = re.compile(
    r"\b(in the (lobby|office|kitchen|conference|meeting|hallway|basement|garage|warehouse|building|drawer|cabinet|closet|corner|cafeteria|break room|back|front|center|city|downtown|north|south|east|west)|"
    r"on the (first|second|third|fourth|fifth|top|ground|left|right) (floor|side)|"
    r"across (the street|from|town)|down the (hall|street|road)|next to (the|my|our)|near the|"
    r"at the (station|airport|front desk|entrance|hotel|conference center|community center|convention center|shopping center|visitor center|office|desk|counter|store|shop|bank|cafe|restaurant|museum|theater|library|factory|warehouse|clinic|hospital|park|gym|lobby|reception|hall|gate|terminal|booth)|"
    r"in room \d+|on (main|oak|elm|first|second|third|fourth|fifth|park|market|center) street|upstairs|downstairs)\b",
    re.I,
)

PERSON_ANS_RE = re.compile(
    r"(?:\b(?:mr|ms|mrs|dr)\.\s*[a-z]+|"
    r"\b(?:director|manager|supervisor|assistant|accountant|receptionist|technician|secretary|president|coordinator|"
    r"engineer|designer|developer|consultant|specialist|analyst|editor|writer|architect|attorney|lawyer|agent|"
    r"clerk|intern|florist|caterer|chef|driver|plumber|electrician|mechanic|contractor|vendor|supplier|client|"
    r"customer|colleague|coworker|staff|team|department|committee|board|agency|company|firm)\b)",
    re.I,
)

PROPER_PERSON_SUBJ_RE = re.compile(
    r"^[A-Z][a-z]{2,}(?:\s+[A-Z][a-z]{2,})?\s+(?:did|does|is|was|will|can|could|has|had|should|would|sent|made|wrote|took|gave|called|organized|managed|approved|handled)\b"
)

METHOD_ANS_RE = re.compile(
    r"^(by\s+[a-z]+ing\b|by\s+(email|phone|bus|train|car|taxi|subway|air|mail|courier|credit card|check))",
    re.I,
)

PRICE_NUM_ANS_RE = re.compile(
    r"(\$\d+|\b\d+\s*(dollars?|cents?|euros?|pounds?|percent|%|copies|tickets|boxes|people|employees|guests|chairs|tables|pages)\b)",
    re.I,
)

INDIRECT_UNKNOWN_RE = re.compile(
    r"\b(don't know|didn't know|not sure|no idea|haven't (decided|heard|checked|seen|read|received|gotten|found)|"
    r"hasn't been (decided|announced|confirmed|finalized)|let me check|i'll check|i'll ask|i'll find out|i'll look|"
    r"ask (ms\.|mr\.|dr\.|the|him|her|your)|check with|check the (website|schedule|email|directory|list|manual)|"
    r"talk to|depends on|you'd better ask|you should ask|i'm still waiting|isn't it on|wasn't it)\b",
    re.I,
)

INDIRECT_STATUS_RE = re.compile(
    r"\b((was|been|is|are|got) (canceled|cancelled|postponed|rescheduled|delayed|moved|closed|sold out)|"
    r"already (left|finished|sent|paid|ordered|booked|closed|sold|eaten|moved|submitted|completed|signed|fixed|repaired)|"
    r"out of (stock|order|paper|office|town)|sold out|closed (for|today|until)|no longer|doesn't work here|retired|quit)\b",
    re.I,
)


def detect_mismatch_reason(q_type: str, opt_en: str) -> Optional[str]:
    ol = (opt_en or "").strip()
    if q_type == "WHO":
        if TIME_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi người nhưng đáp án nêu thời gian)."
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi người nhưng đáp án nêu địa điểm)."
        if PRICE_NUM_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi người nhưng đáp án nêu số lượng/giá tiền)."
    elif q_type == "WHERE":
        if TIME_ANS_RE.search(ol) or FREQ_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi địa điểm nhưng đáp án nêu thời gian)."
        if PRICE_NUM_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi địa điểm nhưng đáp án nêu số lượng/giá tiền)."
    elif q_type == "WHEN":
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời gian nhưng đáp án nêu địa điểm)."
        if FREQ_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời điểm nhưng đáp án nêu tần suất)."
        if METHOD_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời gian nhưng đáp án nêu cách thức)."
    elif q_type == "HOW_OFTEN":
        if METHOD_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi tần suất nhưng đáp án nêu cách thức)."
        if DURATION_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi tần suất nhưng đáp án nêu khoảng thời gian)."
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi tần suất nhưng đáp án nêu địa điểm)."
    elif q_type == "HOW_LONG":
        if FREQ_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời lượng nhưng đáp án nêu tần suất)."
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời lượng nhưng đáp án nêu địa điểm)."
        if METHOD_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi thời lượng nhưng đáp án nêu cách thức)."
    elif q_type in ("HOW_MUCH", "HOW_MANY"):
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi số lượng/giá nhưng đáp án nêu địa điểm)."
        if TIME_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi số lượng/giá nhưng đáp án nêu thời gian)."
    elif q_type == "WHY":
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi lý do nhưng đáp án nêu địa điểm)."
        if TIME_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi lý do nhưng đáp án nêu thời gian)."
    elif q_type == "HOW":
        if PLACE_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi cách thức nhưng đáp án nêu địa điểm)."
        if FREQ_ANS_RE.search(ol):
            return "Lệch dạng câu hỏi (hỏi cách thức nhưng đáp án nêu tần suất)."
    elif q_type == "WHICH":
        if FREQ_ANS_RE.search(ol) or (TIME_ANS_RE.search(ol) and not re.search(r"\b(day|date|time|month|week|session|shift|schedule)\b", ol, re.I)):
            return "Lệch dạng câu hỏi (hỏi lựa chọn nhưng đáp án nêu thời gian/tần suất)."
    return None


def analyze_wrong_option(q_en: str, opt_en: str, q_type: str) -> str:
    ol = (opt_en or "").strip()

    # 1. Yes/No trap on pure Wh- or Choice questions
    if q_type in PURE_WH_TYPES and YES_NO_START_RE.match(ol):
        return "Bẫy Yes/No (câu hỏi Wh- không trả lời Có/Không)."
    if q_type == "CHOICE" and re.match(r"^(yes|yeah|yep|no|nope)\b", ol, re.I):
        return "Bẫy Yes/No (câu hỏi lựa chọn Or không trả lời Có/Không)."

    # 2. Repetition / Word-family / Near-homophone / Topic-association trap
    trap = find_word_traps(q_en, ol)
    if trap:
        kind, qw, ow = trap
        if kind == "repeat":
            return f"Bẫy lặp từ ({qw}), lệch nghĩa câu hỏi."
        elif kind == "family":
            return f"Bẫy từ cùng họ ({qw} ↔ {ow}), lệch chủ đề."
        elif kind == "sound":
            return f"Bẫy gần âm ({qw} ↔ {ow}), lệch chủ đề."
        else:
            return f"Bẫy liên tưởng từ khóa ({qw} → {ow}), lệch câu hỏi."

    # 3. Mismatched question word response
    mismatch = detect_mismatch_reason(q_type, ol)
    if mismatch:
        return mismatch

    # 4. Clean fallback
    if q_type == "CHOICE":
        return "Lệch chủ đề, không chọn hay phản hồi đúng 2 phương án."
    return "Lệch chủ đề, không trả lời đúng trọng tâm câu hỏi."


def analyze_correct_option(q_en: str, opt_en: str, q_type: str) -> str:
    ol = (opt_en or "").strip()

    # Indirect response patterns (very high pedagogical value!)
    if ol.endswith("?"):
        return "Trả lời gián tiếp bằng câu hỏi ngược lại phù hợp ngữ cảnh."
    if INDIRECT_UNKNOWN_RE.search(ol):
        return "Trả lời gián tiếp (chưa rõ thông tin / gợi ý nơi kiểm tra)."
    if INDIRECT_STATUS_RE.search(ol):
        return "Trả lời gián tiếp (nêu tình huống thực tế giải quyết câu hỏi)."

    if q_type == "WHO":
        if (
            PERSON_ANS_RE.search(ol)
            or PROPER_PERSON_SUBJ_RE.search(ol)
            or re.search(r"\b(i |i'm|i'll|we |my |our |he |she |they |it's [A-Z])\b", ol)
        ):
            return "Nêu đúng người / bộ phận phụ trách."
        return "Phản hồi gián tiếp phù hợp câu hỏi người."
    if q_type == "WHERE":
        if PLACE_ANS_RE.search(ol) or re.search(r"\b(in |on |at |near |next to |across |behind |down |upstairs|downstairs|here|there|office|room|floor|street|building|desk|shelf|drawer|table|cabinet|lobby|hall|center|store|shop|park)\b", ol, re.I):
            return "Nêu đúng địa điểm / vị trí."
        return "Phản hồi gián tiếp phù hợp câu hỏi địa điểm."
    if q_type == "WHEN":
        if TIME_ANS_RE.search(ol) or re.search(r"\b(until|before|after|during|as soon as|right now|now|soon|later|today|tonight|morning|afternoon|evening|week|month|year|day|hour|minute|o'clock|p\.?m\.?|a\.?m\.?|\d+)\b", ol, re.I):
            return "Nêu đúng mốc thời gian."
        return "Phản hồi gián tiếp phù hợp câu hỏi thời gian."
    if q_type == "HOW_OFTEN":
        if FREQ_ANS_RE.search(ol) or re.search(r"\b(once|twice|every|times a|each|daily|weekly|monthly)\b", ol, re.I):
            return "Nêu đúng tần suất thực hiện."
        return "Phản hồi gián tiếp phù hợp câu hỏi tần suất."
    if q_type == "HOW_LONG":
        if DURATION_ANS_RE.search(ol) or re.search(r"\b(minutes?|hours?|days?|weeks?|months?|years?|until|for |about |only |just )\b", ol, re.I):
            return "Nêu đúng khoảng thời gian / độ dài."
        return "Phản hồi gián tiếp phù hợp câu hỏi thời lượng."
    if q_type in ("HOW_MUCH", "HOW_MANY"):
        if PRICE_NUM_ANS_RE.search(ol) or re.search(r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|dozen|hundred|thousand|free|half|all|enough|plenty|few|several|only|about|around)\b", ol, re.I):
            return "Nêu đúng số lượng / chi phí."
        return "Phản hồi gián tiếp phù hợp câu hỏi số lượng / chi phí."
    if q_type == "HOW_FAR":
        return "Nêu đúng khoảng cách hoặc thời gian di chuyển."
    if q_type == "WHY":
        if re.search(r"\b(because|to |for |so that|since )\b", ol, re.I):
            return "Nêu trực tiếp lý do / mục đích."
        return "Giải thích lý do gián tiếp phù hợp ngữ cảnh."
    if q_type == "HOW":
        if METHOD_ANS_RE.search(ol) or re.search(r"\b(very |really |pretty |quite |great|good|well|fine|easy|hard|fast|slow|by |with |using )\b", ol, re.I):
            return "Nêu đúng cách thức hoặc đánh giá tình trạng."
        return "Phản hồi phù hợp câu hỏi cách thức / tình trạng."
    if q_type == "CHOICE":
        if re.search(r"\b(either|neither|both|whichever|up to you|doesn't matter)\b", ol, re.I):
            return "Chọn linh hoạt (cả hai / tùy ý / không chọn phương án nào)."
        return "Chọn trực tiếp hoặc phản hồi hợp lý với 2 phương án."
    if q_type in ("YES_NO", "TAG", "NEGATIVE"):
        if YES_NO_START_RE.match(ol):
            return "Xác nhận trực tiếp (Có/Không) đúng ý câu hỏi."
        return "Phản hồi gián tiếp đúng ý câu hỏi (không cần nói Yes/No)."
    if q_type in ("REQUEST", "SUGGESTION"):
        return "Đồng ý, từ chối lịch sự hoặc đưa gợi ý tiếp nối phù hợp."
    if q_type == "STATEMENT":
        return "Phản hồi tự nhiên, bám sát tình huống câu trần thuật."
    if q_type == "EMBEDDED_WH":
        return "Cung cấp đúng thông tin hoặc phản hồi phù hợp câu hỏi."
    return "Cung cấp đúng thông tin trọng tâm câu hỏi."


def build_explanation(q_en: str, opts_en: Dict[str, str], correct: str) -> str:
    q_type, type_label = classify_question(q_en)
    correct = (correct or "").strip().upper()
    lines = [f"Dạng câu: {type_label}"]

    correct_text = opts_en.get(correct, "")
    lines.append(f"✓ ({correct}): {analyze_correct_option(q_en, correct_text, q_type)}")

    for letter in ("A", "B", "C"):
        if letter == correct:
            continue
        w_text = opts_en.get(letter, "")
        lines.append(f"✕ ({letter}): {analyze_wrong_option(q_en, w_text, q_type)}")

    return "\n".join(lines)


def connect_ssh() -> paramiko.SSHClient:
    ssh = paramiko.SSHClient()
    ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
    ssh.connect(SSH_HOST, username=SSH_USER, password=SSH_PASS, timeout=15)
    return ssh


def fetch_part2_questions(ssh: paramiko.SSHClient) -> List[dict]:
    sql = (
        "SELECT json_agg(row_to_json(r)) FROM ("
        "SELECT q.id, t.year, t.test_number, q.question_number, "
        "q.transcript_question_en, q.transcript_options_en, q.correct_answer "
        "FROM questions q JOIN exam_tests t ON t.id = q.test_id "
        "WHERE q.part_number = 2 "
        "ORDER BY t.year, t.test_number, q.question_number"
        ") r;"
    )
    cmd = f'docker exec ets-toeic-postgres psql -U ets_toeic_user -d ets_toeic -t -A -c "{sql}"'
    _, stdout, stderr = ssh.exec_command(cmd)
    out = stdout.read().decode("utf-8", errors="replace").strip()
    err = stderr.read().decode("utf-8", errors="replace").strip()
    if err:
        print("STDERR:", err, file=sys.stderr)
    return json.loads(out)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--dry-run", action="store_true")
    parser.add_argument("--sample", type=int, default=25)
    parser.add_argument("--apply", action="store_true")
    args = parser.parse_args()

    ssh = connect_ssh()
    try:
        rows = fetch_part2_questions(ssh)
        print(f"Fetched {len(rows)} Part 2 questions.")

        trap_counts = {"yes_no": 0, "repeat": 0, "family": 0, "sound": 0, "topic": 0, "mismatch": 0, "fallback": 0}
        updates: List[Tuple[int, str]] = []

        for r in rows:
            exp = build_explanation(
                r.get("transcript_question_en") or "",
                r.get("transcript_options_en") or {},
                r.get("correct_answer") or "",
            )
            updates.append((r["id"], exp))
            for line in exp.splitlines():
                if not line.startswith("✕"):
                    continue
                if "Bẫy Yes/No" in line:
                    trap_counts["yes_no"] += 1
                elif "Bẫy lặp từ" in line:
                    trap_counts["repeat"] += 1
                elif "Bẫy từ cùng họ" in line:
                    trap_counts["family"] += 1
                elif "Bẫy gần âm" in line:
                    trap_counts["sound"] += 1
                elif "Bẫy liên tưởng" in line:
                    trap_counts["topic"] += 1
                elif "Lệch dạng câu hỏi" in line:
                    trap_counts["mismatch"] += 1
                else:
                    trap_counts["fallback"] += 1

        total_wrong = sum(trap_counts.values())
        specific = total_wrong - trap_counts["fallback"]
        print(f"Distractor stats ({total_wrong} wrong options):")
        for k, v in trap_counts.items():
            print(f"  {k:10s}: {v:4d} ({v * 100.0 / max(1, total_wrong):.1f}%)")
        print(f"  Specific trap identified: {specific}/{total_wrong} ({specific * 100.0 / max(1, total_wrong):.1f}%)")

        if args.dry_run or not args.apply:
            step = max(1, len(rows) // max(1, args.sample))
            print("\n=== SAMPLE OUTPUTS ===")
            for i in range(0, len(rows), step)[: args.sample]:
                r = rows[i]
                _, exp = updates[i]
                print(f"\n[{r['year']} T{r['test_number']} Q{r['question_number']}] (Ans: {r['correct_answer']})")
                print(f"  Q: {r['transcript_question_en']}")
                opts = r.get("transcript_options_en") or {}
                for l in ("A", "B", "C"):
                    print(f"  ({l}) {opts.get(l, '')}")
                print("  ---")
                for ln in exp.splitlines():
                    print(f"  {ln}")
            return

        # Apply batch update inside a single transaction via stdin to psql
        sql_lines = ["BEGIN;"]
        for qid, exp in updates:
            safe = exp.replace("'", "''")
            sql_lines.append(f"UPDATE questions SET explanation_vi = '{safe}' WHERE id = {int(qid)} AND part_number = 2;")
        sql_lines.append("COMMIT;")
        sql_blob = "\n".join(sql_lines)

        cmd = "docker exec -i ets-toeic-postgres psql -v ON_ERROR_STOP=1 -U ets_toeic_user -d ets_toeic"
        stdin, stdout, stderr = ssh.exec_command(cmd)
        stdin.write(sql_blob)
        stdin.channel.shutdown_write()
        out = stdout.read().decode("utf-8", errors="replace")
        err = stderr.read().decode("utf-8", errors="replace")
        exit_status = stdout.channel.recv_exit_status()
        if exit_status != 0:
            print("ERROR applying SQL:", err, file=sys.stderr)
            sys.exit(exit_status)
        print(f"Updated {len(updates)} Part 2 questions cleanly. Tail output:")
        print("\n".join(out.strip().splitlines()[-5:]))
    finally:
        ssh.close()


if __name__ == "__main__":
    main()
