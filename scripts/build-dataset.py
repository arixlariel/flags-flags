#!/usr/bin/env python3
"""
Builds src/data/dataset.json for flags.flags by combining:
  - mledoze/countries metadata (250 modern ISO countries/territories)
  - public/flags/iso/*.svg (255 real aspect-ratio SVGs, updated for 2022-2026 changes)
  - public/flags/hist/*.svg (116 real historical SVGs from Wikimedia Commons)
  - Curated 1900-2026 historical timelines, dissolved states, and dynamic organizations
"""

import glob
import json
import math
import os
import re
import shutil
import struct
import subprocess
import tempfile
import zlib
from datetime import datetime, timezone

ROOT = "/Users/arixlariel/Desktop/software/flags.flags"
ISO_DIR = os.path.join(ROOT, "public", "flags", "iso")
HIST_DIR = os.path.join(ROOT, "public", "flags", "hist")
OUT_PATH = os.path.join(ROOT, "src", "data", "dataset.json")
MLEDOZE_PATH = "/tmp/mledoze-countries.json"

MIN_YEAR = 1900
MAX_YEAR = 2026

# Clean Spanish name overrides where mledoze translations are verbose or awkward
SPANISH_NAME_OVERRIDES = {
    "us": "Estados Unidos",
    "gb": "Reino Unido",
    "nl": "Países Bajos",
    "cz": "Chequia",
    "kr": "Corea del Sur",
    "kp": "Corea del Norte",
    "va": "Ciudad del Vaticano",
    "ps": "Palestina",
    "mk": "Macedonia del Norte",
    "sz": "Esuatini",
    "cv": "Cabo Verde",
    "ci": "Costa de Marfil",
    "tl": "Timor Oriental",
    "ae": "Emiratos Árabes Unidos",
    "sa": "Arabia Saudita",
    "cd": "República Democrática del Congo",
    "cg": "República del Congo",
    "cf": "República Centroafricana",
    "do": "República Dominicana",
    "gq": "Guinea Ecuatorial",
    "gw": "Guinea-Bisáu",
    "pg": "Papúa Nueva Guinea",
    "tt": "Trinidad y Tobago",
    "kn": "San Cristóbal y Nieves",
    "vc": "San Vicente y las Granadinas",
    "st": "Santo Tomé y Príncipe",
    "ag": "Antigua y Barbuda",
    "sb": "Islas Salomón",
    "mh": "Islas Marshall",
    "fm": "Micronesia",
    "nz": "Nueva Zelanda",
    "za": "Sudáfrica",
    "ss": "Sudán del Sur",
    "sl": "Sierra Leona",
    "tw": "Taiwán",
    "xk": "Kosovo",
    "ba": "Bosnia y Herzegovina",
    "bn": "Brunéi",
    "mm": "Myanmar",
    "la": "Laos",
    "sy": "Siria",
    "ru": "Rusia",
    "ir": "Irán",
    "vn": "Vietnam",
    "tz": "Tanzania",
    "bo": "Bolivia",
    "ve": "Venezuela",
    "md": "Moldavia",
    "by": "Bielorrusia",
    "tr": "Turquía",
    "pr": "Puerto Rico",
    "hk": "Hong Kong",
    "mo": "Macao",
    "gl": "Groenlandia",
    "fo": "Islas Feroe",
    "pf": "Polinesia Francesa",
    "nc": "Nueva Caledonia",
    "eh": "Sáhara Occidental",
    "aq": "Antártida",
    "gs": "Islas Georgias del Sur y Sandwich del Sur",
    "tf": "Tierras Australes y Antárticas Francesas",
    "hm": "Islas Heard y McDonald",
    "bv": "Isla Bouvet",
}

EXTRA_ALIASES = {
    "us": ["EEUU", "EE. UU.", "USA", "Estados Unidos de América", "United States"],
    "gb": ["UK", "Gran Bretaña", "Inglaterra", "United Kingdom", "Britain"],
    "nl": ["Holanda", "Holland", "Netherlands"],
    "cz": ["República Checa", "Czech Republic", "Czechia"],
    "va": ["Vaticano", "Santa Sede", "Vatican", "Holy See"],
    "ps": ["Estado de Palestina", "Palestine"],
    "mk": ["Macedonia", "North Macedonia"],
    "sz": ["Suazilandia", "Swaziland", "Eswatini"],
    "ci": ["Ivory Coast", "Cote d'Ivoire"],
    "cd": ["RDC", "Congo-Kinsasa", "Zaire", "DR Congo", "DRC"],
    "cg": ["Congo", "Congo-Brazzaville", "Republic of the Congo"],
    "ae": ["EAU", "UAE", "Emiratos"],
    "sa": ["Arabia Saudí", "Saudi Arabia"],
    "kr": ["Corea", "South Korea", "República de Corea"],
    "kp": ["North Korea", "RPDC"],
    "mm": ["Birmania", "Burma", "Myanmar"],
    "ir": ["Persia", "Iran"],
    "th": ["Siam", "Thailand"],
    "lk": ["Ceilán", "Ceylon", "Sri Lanka"],
    "tw": ["República de China", "Formosa", "Taiwan"],
    "tr": ["Türkiye", "Turkiye", "Turkey"],
    "ru": ["Federación Rusa", "Russia"],
    "cn": ["República Popular China", "RPC", "China"],
    "es": ["Reino de España", "Spain"],
    "de": ["RFA", "Alemania Occidental", "Germany"],
    "by": ["Belarús", "Belarus"],
    "md": ["Moldova"],
    "bo": ["Estado Plurinacional de Bolivia"],
    "ve": ["República Bolivariana de Venezuela"],
    "fm": ["Estados Federados de Micronesia"],
    "bs": ["Las Bahamas", "Bahamas"],
    "gm": ["La Gambia", "Gambia"],
    "do": ["RD", "Dominican Republic"],
    "cf": ["RCA", "Central African Republic"],
    "za": ["RSA", "South Africa"],
    "aq": ["Antarctica", "Tratado Antártico"],
    "gs": ["South Georgia", "Georgias del Sur", "Sandwich del Sur"],
    "tf": ["TAAF", "French Southern and Antarctic Lands", "Tierras Australes Francesas"],
    "hm": ["Heard Island", "Heard y McDonald"],
    "bv": ["Bouvet", "Bouvet Island"],
    "eh": ["RASD", "República Árabe Saharaui Democrática", "Western Sahara", "Sáhara"],
    "ck": ["Cook Islands"],
    "nu": ["Niue"],
}

# Curated visual similarity groups for ultra-hard Clásico distractors
VISUAL_GROUPS = {
    # Red-white-blue horizontal/vertical
    "fr": "tri-v-bwr", "nl": "tri-h-rwb", "lu": "tri-h-rwb", "py": "tri-h-rwb",
    "hr": "tri-h-rwb", "rs": "tri-h-rwb", "si": "tri-h-wbr", "sk": "tri-h-wbr",
    "ru": "tri-h-wbr", "cz": "chevron-rwb", "ph": "chevron-rwb", "cu": "stripes-rwb",
    "pr": "stripes-rwb", "us": "stripes-rwb", "lr": "stripes-rwb", "my": "stripes-rwb",
    "cl": "canton-rwb", "tw": "canton-rwb", "ws": "canton-rwb",
    # Blue-yellow-red vertical (Romania/Chad/Andorra/Moldova)
    "ro": "tri-v-byr", "td": "tri-v-byr", "ad": "tri-v-byr", "md": "tri-v-byr",
    # Gran Colombia (yellow-blue-red horizontal)
    "co": "tri-h-ybr", "ec": "tri-h-ybr", "ve": "tri-h-ybr", "am": "tri-h-rbo",
    # Red/White bicolors (Poland/Indonesia/Monaco/Singapore/Malta/Austria/Latvia/Peru/Bahrain/Qatar)
    "pl": "bicolor-rw", "id": "bicolor-rw", "mc": "bicolor-rw", "sg": "bicolor-rw",
    "mt": "bicolor-rw", "at": "bicolor-rw", "lv": "bicolor-rw", "pe": "bicolor-rw",
    "bh": "bicolor-rw", "qa": "bicolor-rw", "jp": "bicolor-rw", "gl": "bicolor-rw",
    "ca": "bicolor-rw", "ch": "bicolor-rw", "to": "bicolor-rw", "ge": "bicolor-rw",
    "smom": "bicolor-rw", "gb-eng": "bicolor-rw",
    "dk": "nordic-cross", "no": "nordic-cross", "se": "nordic-cross", "fi": "nordic-cross",
    "is": "nordic-cross", "fo": "nordic-cross", "ax": "nordic-cross",
    # Ireland / Ivory Coast / Italy / Mexico / Hungary / Bulgaria / India / Niger
    "ie": "tri-v-gwo", "ci": "tri-v-gwo", "it": "tri-v-gwo", "mx": "tri-v-gwo",
    "hu": "tri-h-rwg", "bg": "tri-h-rwg", "ir": "tri-h-rwg", "tj": "tri-h-rwg",
    "in": "tri-h-owg", "ne": "tri-h-owg",
    # Pan-African (green-yellow-red)
    "ml": "pan-african", "gn": "pan-african", "sn": "pan-african", "cm": "pan-african",
    "gh": "pan-african", "et": "pan-african", "bj": "pan-african", "bf": "pan-african",
    "cg": "pan-african", "gw": "pan-african", "st": "pan-african", "tg": "pan-african",
    "bo": "pan-african", "lt": "pan-african", "mm": "pan-african", "zw": "pan-african",
    "gy": "pan-african", "gd": "pan-african", "mr": "pan-african",
    # Pan-Arab (red-white-black-green)
    "eg": "pan-arab", "sy": "pan-arab", "iq": "pan-arab", "ye": "pan-arab",
    "jo": "pan-arab", "ps": "pan-arab", "sd": "pan-arab", "kw": "pan-arab",
    "ae": "pan-arab", "ly": "pan-arab", "om": "pan-arab", "eh": "pan-arab",
    "so-sl": "pan-arab",
    # Central America & Rio de la Plata (blue-white-blue)
    "ar": "blue-white-blue", "uy": "blue-white-blue", "hn": "blue-white-blue",
    "ni": "blue-white-blue", "sv": "blue-white-blue", "gt": "blue-white-blue",
    "cr": "blue-white-blue", "il": "blue-white-blue", "gr": "blue-white-blue",
    "bw": "blue-white-blue", "fm": "blue-white-blue", "so": "blue-white-blue",
    "sm": "blue-white-blue", "aq": "blue-white-blue", "gb-sct": "blue-white-blue",
    # Union Jack cantons
    "au": "union-jack", "nz": "union-jack", "fj": "union-jack", "tv": "union-jack",
    "ck": "union-jack", "nu": "union-jack", "gb": "union-jack", "bm": "union-jack",
    "ky": "union-jack", "fk": "union-jack", "vg": "union-jack", "tc": "union-jack",
    "ms": "union-jack", "ai": "union-jack", "sh": "union-jack", "pn": "union-jack",
    "gs": "union-jack", "io": "union-jack",
    # Star & crescent
    "tr": "crescent", "tn": "crescent", "dz": "crescent", "pk": "crescent",
    "az": "crescent", "tm": "crescent", "uz": "crescent", "km": "crescent",
    "mv": "crescent", "cy-nc": "crescent",
    # Black-red-gold / Belgium / Germany / Uganda / Angola / PNG
    "de": "black-red-gold", "be": "black-red-gold", "ug": "black-red-gold",
    "ao": "black-red-gold", "pg": "black-red-gold", "tl": "black-red-gold",
    # Blue-yellow (Ukraine, Sweden, Palau, Kazakhstan, Rwanda, Barbados, Bosnia)
    "ua": "blue-yellow", "kz": "blue-yellow", "pw": "blue-yellow", "bb": "blue-yellow",
    "ba": "blue-yellow", "rw": "blue-yellow", "lc": "blue-yellow", "bs": "blue-yellow",
    "vc": "blue-yellow", "nr": "blue-yellow", "cw": "blue-yellow", "aw": "blue-yellow",
    "mh": "blue-yellow", "sb": "blue-yellow", "tk": "blue-yellow",
    # Red field / stars / dragons
    "vn": "red-star", "cn": "red-star", "ma": "red-star", "kg": "red-star",
    "me": "red-star", "al": "red-star", "mk": "red-star", "bd": "circle-center",
    "hk": "red-star", "im": "red-star",
    # Multi-color / chevron / diagonal African & Caribbean
    "za": "chevron-multi", "jm": "chevron-multi", "na": "chevron-multi", "tz": "chevron-multi",
    "tt": "chevron-multi", "cd": "chevron-multi", "kn": "chevron-multi", "sc": "chevron-multi",
    "mz": "chevron-multi", "ke": "chevron-multi", "ss": "chevron-multi", "vu": "chevron-multi",
    "sz": "chevron-multi", "dj": "chevron-multi", "er": "chevron-multi", "gq": "chevron-multi",
    # Baltic / Eastern / Red-Green
    "ee": "baltic", "by": "red-green", "pt": "red-green", "mg": "red-green",
    "md-pmr": "red-green",
}

# Bi-directional exact vexillological twins AND notorious human name-confusion traps
# Every group connects all members as high-priority trapPeers in Clásico.
HARD_TRAP_GROUPS = [
    # Exact visual twin cliques
    ["ro", "td", "ad", "md"],
    ["id", "mc", "pl", "sg", "mt", "gl"],
    ["at", "lv", "pe", "lb", "ca"],
    ["bh", "qa"],
    ["ie", "ci", "it", "mx", "in", "ne"],
    ["hu", "bg", "ir", "tj", "it"],
    ["nl", "lu", "py", "hr", "fr"],
    ["ru", "si", "sk", "rs", "hr", "cz"],
    ["co", "ec", "ve", "am"],
    ["eg", "sy", "iq", "ye", "sd", "jo", "ps", "kw", "ae", "eh", "so-sl"],
    ["ml", "gn", "sn", "cm", "gh", "bj", "bf", "cg", "gw", "st", "tg", "et", "bo", "lt", "mm"],
    ["sv", "hn", "ni", "ar", "uy", "gt", "il", "gr"],
    ["au", "nz", "ck", "nu", "fj", "tv", "bm", "ky", "fk", "vg", "tc", "ms", "ai", "sh", "pn", "gs", "io"],
    ["dk", "no", "is", "se", "fi", "fo", "ax"],
    ["us", "lr", "my", "pr", "cu", "cl", "tw", "ws", "th", "cr", "kp", "pa"],
    ["tr", "tn", "dz", "pk", "az", "tm", "uz", "km", "mv", "cy-nc", "mr", "ly"],
    ["de", "be", "ug", "ao", "pg", "tl"],
    ["jp", "bd", "pw", "kr", "la", "gl", "mk", "kg"],
    ["ch", "to", "dk", "smom", "mt", "ge", "gb-eng"],
    ["vn", "cn", "ma", "kg", "me", "al", "mk", "hk", "im"],
    ["ua", "se", "pw", "kz", "bb", "ba", "rw", "lc", "bs", "vc", "nr", "cw", "aw", "mh", "sb"],
    ["za", "vu", "jm", "na", "tz", "mz", "ke", "ss", "zw", "sz", "gy", "kn", "sc", "dj", "er"],
    ["by", "md-pmr", "pt", "mg", "om", "bg", "dz", "pk"],
    ["sm", "va", "mc", "ad", "li", "mt", "smom"],
    ["gb-sct", "gr", "il", "hn", "fm", "so", "aq"],
    ["ab", "os", "md-pmr", "ge", "ru", "cy-nc", "so-sl", "xk", "eh"],
    # Notorious cognitive / name-trap pairs & micro-regions
    ["at", "au"],
    ["si", "sk"],
    ["ne", "ng"],
    ["gm", "zm", "zw", "na"],
    ["gn", "gw", "gq", "pg", "gy"],
    ["cg", "cd"],
    ["dm", "do"],
    ["ir", "iq"],
    ["se", "ch"],
    ["mr", "mu"],
    ["ml", "mw"],
    ["py", "uy"],
    ["lv", "lt", "ee"],
    ["so", "so-sl", "dj", "er"],
    ["cy", "cy-nc", "gr", "tr"],
    ["kr", "kp"],
    ["sd", "ss"],
    ["cn", "tw", "hk", "mo"],
    ["om", "ye", "bh", "qa", "kw", "ae"],
    ["ag", "kn", "vc", "lc", "gd", "bb", "tt", "dm", "bs", "jm"],
    ["mh", "fm", "pw", "nr", "ki", "tv", "ws", "to", "vu", "sb", "fj", "ck", "nu"],
    ["kz", "kg", "tj", "tm", "uz"],
    ["al", "me", "mk", "xk", "ba", "rs", "hr", "si"],
    ["sealand", "liberland", "smom", "va", "mc", "ad", "sm", "li"],
]

def build_trap_peer_map() -> dict:
    peers: dict[str, set[str]] = {}
    for group in HARD_TRAP_GROUPS:
        for a in group:
            s = peers.setdefault(a, set())
            for b in group:
                if b != a:
                    s.add(b)
    return {k: sorted(v) for k, v in peers.items()}

TRAP_PEER_MAP = build_trap_peer_map()

# Sovereignty / independence start year on 1900-2026 timeline for countries born after 1900
INDEPENDENCE_YEAR = {
    "au": 1901, "cu": 1902, "pa": 1903, "no": 1905, "nz": 1907, "bg": 1908, "za": 1910,
    "al": 1912, "mn": 1911, "fi": 1917, "ee": 1918, "lv": 1918, "lt": 1918, "pl": 1918,
    "hu": 1918, "at": 1918, "is": 1918, "af": 1919, "ie": 1922, "eg": 1922, "tr": 1923,
    "va": 1929, "iq": 1932, "sa": 1932, "lb": 1943, "sy": 1946, "jo": 1946, "ph": 1946,
    "in": 1947, "pk": 1947, "mm": 1948, "lk": 1948, "il": 1948, "kr": 1948, "kp": 1948,
    "id": 1945, "vn": 1945, "la": 1953, "kh": 1953, "ly": 1951, "ma": 1956, "tn": 1956,
    "sd": 1956, "gh": 1957, "my": 1957, "gn": 1958,
    # 1960 Year of Africa
    "cm": 1960, "tg": 1960, "mg": 1960, "cd": 1960, "so": 1960, "bj": 1960, "ne": 1960,
    "bf": 1960, "ci": 1960, "td": 1960, "cf": 1960, "cg": 1960, "ga": 1960, "sn": 1960,
    "ml": 1960, "ng": 1960, "mr": 1960, "cy": 1960,
    # 1961-1969
    "sl": 1961, "kw": 1961, "tz": 1961, "ws": 1962, "dz": 1962, "bi": 1962, "rw": 1962,
    "jm": 1962, "tt": 1962, "ug": 1962, "ke": 1963, "mw": 1964, "mt": 1964, "zm": 1964,
    "gm": 1965, "mv": 1965, "sg": 1965, "gy": 1966, "bw": 1966, "ls": 1966, "bb": 1966,
    "mu": 1968, "nr": 1968, "sz": 1968, "gq": 1968,
    # 1970-1989
    "to": 1970, "fj": 1970, "bh": 1971, "qa": 1971, "ae": 1971, "bd": 1971, "bs": 1973,
    "gd": 1974, "gw": 1974, "mz": 1975, "cv": 1975, "km": 1975, "st": 1975, "pg": 1975,
    "ao": 1975, "sr": 1975, "sc": 1976, "dj": 1977, "sb": 1978, "tv": 1978, "dm": 1978,
    "lc": 1979, "ki": 1979, "vc": 1979, "zw": 1980, "vu": 1980, "bz": 1981, "ag": 1981,
    "kn": 1983, "bn": 1984, "mh": 1986, "fm": 1986, "ps": 1988,
    # 1990-2011
    "na": 1990, "ye": 1990, "ru": 1991, "ua": 1991, "by": 1991, "kz": 1991, "uz": 1991,
    "ge": 1991, "az": 1991, "md": 1991, "kg": 1991, "tj": 1991, "am": 1991, "tm": 1991,
    "hr": 1991, "si": 1991, "mk": 1991, "ba": 1992, "cz": 1993, "sk": 1993, "er": 1993,
    "pw": 1994, "tl": 2002, "rs": 2006, "me": 2006, "xk": 2008, "ss": 2011,
    "tw": 1949,
}

# Multi-flag histories for modern countries (using verified public/flags/hist/*.svg + iso/*.svg)
COUNTRY_HISTORIES = {
    "es": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/es-1785.svg", "from": 1785, "to": 1872, "title": "Rojigualda de Carlos III", "note": "Adoptada en 1785 para distinguir los buques españoles en alta mar."},
            {"svg": "hist/es-1873.svg", "from": 1873, "to": 1874, "title": "Primera República Española", "note": "Suprimió la corona real del escudo manteniendo la rojigualda."},
            {"svg": "hist/es-1785.svg", "from": 1875, "to": 1930, "title": "Restauración borbónica", "note": "Recuperó la corona real durante los reinados de Alfonso XII y Alfonso XIII."},
            {"svg": "hist/es-1931.svg", "from": 1931, "to": 1938, "title": "Segunda República Española", "note": "Tricolor rojo, amarillo y morado con corona mural en el escudo."},
            {"svg": "hist/es-1945.svg", "from": 1939, "to": 1976, "title": "Dictadura franquista", "note": "Rojigualda con el Águila de San Juan y el lema Una, Grande y Libre."},
            {"svg": "hist/es-1977.svg", "from": 1977, "to": 1980, "title": "Transición española", "note": "Diseño transitorio con el águila de alas abiertas antes del escudo constitucional."},
            {"svg": "iso/es.svg", "from": 1981, "to": None, "title": "Bandera constitucional actual", "note": "Escudo oficial aprobado por Ley 33/1981 con las Columnas de Hércules."},
        ],
    },
    "de": {
        "existFrom": 1900,
        "historicalNames": [
            {"from": 1900, "to": 1918, "nameEs": "Imperio Alemán", "nameEn": "German Empire"},
            {"from": 1919, "to": 1932, "nameEs": "República de Weimar", "nameEn": "Weimar Republic"},
            {"from": 1933, "to": 1945, "nameEs": "Alemania (Tercer Reich)", "nameEn": "Germany (Third Reich)"},
            {"from": 1949, "to": 1989, "nameEs": "Alemania Occidental (RFA)", "nameEn": "West Germany"},
        ],
        "flags": [
            {"svg": "hist/de-1871.svg", "from": 1871, "to": 1918, "title": "Imperio Alemán", "note": "Tricolor negro, blanco y rojo de la unificación alemana de 1871."},
            {"svg": "iso/de.svg", "from": 1919, "to": 1932, "title": "República de Weimar", "note": "Adoptó los colores democráticos negro, rojo y oro."},
            {"svg": "hist/de-1933.svg", "from": 1933, "to": 1934, "title": "Transición 1933–1935", "note": "Restauró brevemente la tricolor imperial junto a la bandera del partido nazi."},
            {"svg": "hist/de-1935.svg", "from": 1935, "to": 1945, "title": "Alemania nazi (1935–1945)", "note": "Bandera única estatal del Tercer Reich hasta la capitulación de mayo de 1945."},
            {"svg": "iso/de.svg", "from": 1949, "to": None, "title": "República Federal de Alemania", "note": "Recuperó en 1949 la tricolor negro, rojo y oro; unificada para toda Alemania en 1990."},
        ],
    },
    "us": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/us-1896.svg", "from": 1896, "to": 1907, "title": "45 estrellas (Utah)", "note": "Estuvo vigente al entrar en el siglo XX tras la admisión de Utah."},
            {"svg": "hist/us-1908.svg", "from": 1908, "to": 1911, "title": "46 estrellas (Oklahoma)", "note": "Sumó una estrella al incorporarse Oklahoma como estado 46."},
            {"svg": "hist/us-1912.svg", "from": 1912, "to": 1958, "title": "48 estrellas (Nuevo México y Arizona)", "note": "Ondeó durante 47 años, incluyendo ambas Guerras Mundiales."},
            {"svg": "hist/us-1959.svg", "from": 1959, "to": 1959, "title": "49 estrellas (Alaska)", "note": "Solo duró un año exacto (4 de julio de 1959 a 1960)."},
            {"svg": "iso/us.svg", "from": 1960, "to": None, "title": "50 estrellas (Hawái)", "note": "Diseño vigente desde el 4 de julio de 1960 tras la entrada de Hawái."},
        ],
    },
    "cn": {
        "existFrom": 1900,
        "historicalNames": [
            {"from": 1900, "to": 1911, "nameEs": "Dinastía Qing (China)", "nameEn": "Qing Dynasty"},
            {"from": 1912, "to": 1948, "nameEs": "República de China", "nameEn": "Republic of China"},
        ],
        "flags": [
            {"svg": "hist/cn-1889.svg", "from": 1889, "to": 1911, "title": "Dinastía Qing (Dragón Amarillo)", "note": "Última dinastía imperial china antes de la Revolución de Xinhai."},
            {"svg": "hist/cn-1912.svg", "from": 1912, "to": 1927, "title": "Cinco Razas bajo una Unión", "note": "Primera bandera de la República de China (rojo, amarillo, azul, blanco y negro)."},
            {"svg": "iso/tw.svg", "from": 1928, "to": 1948, "title": "República de China (Gobierno Nacionalista)", "note": "Sol blanco sobre cielo azul en cantón rojo; hoy sigue siendo la bandera de Taiwán."},
            {"svg": "iso/cn.svg", "from": 1949, "to": None, "title": "República Popular China", "note": "Cinco estrellas amarillas sobre fondo rojo adoptadas el 1 de octubre de 1949."},
        ],
    },
    "sy": {
        "flags": [
            {"svg": "hist/sy-1932.svg", "from": 1932, "to": 1957, "title": "República Siria (Independencia)", "note": "Verde, blanco y negro con tres estrellas rojas."},
            {"svg": "hist/uar-1958.svg", "from": 1958, "to": 1960, "title": "República Árabe Unida (con Egipto)", "note": "Unión política entre Siria y Egipto con dos estrellas verdes."},
            {"svg": "hist/sy-1932.svg", "from": 1961, "to": 1962, "title": "Restauración de la bandera de independencia", "note": "Readoptada brevemente tras la disolución de la RAU."},
            {"svg": "hist/sy-1963.svg", "from": 1963, "to": 1971, "title": "Siria baazista (tres estrellas verdes)", "note": "Adoptada tras el golpe de Estado de 1963."},
            {"svg": "hist/sy-1972.svg", "from": 1972, "to": 1979, "title": "Federación de Repúblicas Árabes", "note": "Incluyó el Halcón de Quraish dorado en la franja central."},
            {"svg": "hist/sy-1980.svg", "from": 1980, "to": 2023, "title": "República Árabe Siria (1980–2024)", "note": "Tricolor rojo, blanco y negro con dos estrellas verdes hasta diciembre de 2024."},
            {"svg": "iso/sy.svg", "from": 2024, "to": None, "title": "Nueva bandera oficial de Siria (2024)", "note": "Adoptada en diciembre de 2024 recuperando la tricolor verde-blanca-negra de tres estrellas."},
        ],
    },
    "af": {
        "flags": [
            {"svg": "hist/af-1930.svg", "from": 1930, "to": 1973, "title": "Reino de Afganistán", "note": "Tricolor negro, rojo y verde durante la monarquía."},
            {"svg": "hist/af-1974.svg", "from": 1974, "to": 1978, "title": "República de Afganistán (Daoud)", "note": "Franjas horizontales con el águila republicana en el cantón."},
            {"svg": "hist/af-1980.svg", "from": 1980, "to": 1991, "title": "República Democrática de Afganistán", "note": "Diseño socialista durante la presencia soviética."},
            {"svg": "hist/af-1992.svg", "from": 1992, "to": 2003, "title": "Estado Islámico de Afganistán", "note": "Franjas verde, blanca y negra tras la caída del gobierno comunista."},
            {"svg": "hist/af-2004.svg", "from": 2004, "to": 2020, "title": "República Islámica de Afganistán", "note": "Tricolor vertical con emblema nacional dorado en el centro."},
            {"svg": "hist/af-2021.svg", "from": 2021, "to": None, "title": "Emirato Islámico de Afganistán (de facto)", "note": "Bandera blanca con la Shahada en negro desde agosto de 2021."},
        ],
    },
    "iq": {
        "flags": [
            {"svg": "hist/iq-1924.svg", "from": 1924, "to": 1958, "title": "Reino de Irak (Hachemita)", "note": "Trapecio rojo con dos estrellas blancas de siete puntas."},
            {"svg": "hist/iq-1959.svg", "from": 1959, "to": 1962, "title": "República de Irak (Qasim)", "note": "Franjas verticales con la estrella de Ishtar roja y amarilla."},
            {"svg": "hist/iq-1963.svg", "from": 1963, "to": 1990, "title": "Irak (tres estrellas verdes)", "note": "Bandera panárabe con tres estrellas en la franja blanca."},
            {"svg": "hist/iq-1991.svg", "from": 1991, "to": 2007, "title": "Irak (1991–2008)", "note": "Añadió el Takbir («Allahu Akbar») entre las tres estrellas en 1991."},
            {"svg": "iso/iq.svg", "from": 2008, "to": None, "title": "Bandera actual de Irak", "note": "Eliminó las tres estrellas y estilizó la inscripción cúfica verde."},
        ],
    },
    "ir": {
        "existFrom": 1900,
        "historicalNames": [{"from": 1900, "to": 1934, "nameEs": "Persia", "nameEn": "Persia"}],
        "flags": [
            {"svg": "hist/ir-1907.svg", "from": 1907, "to": 1963, "title": "Persia / Irán (León y Sol clásico)", "note": "Tricolor verde, blanca y roja con el histórico emblema del León y el Sol."},
            {"svg": "hist/ir-1964.svg", "from": 1964, "to": 1979, "title": "Estado Imperial de Irán (Pahlaví)", "note": "Versión estilizada del León y Sol durante el reinado del Sah."},
            {"svg": "iso/ir.svg", "from": 1980, "to": None, "title": "República Islámica de Irán", "note": "Adoptada en 1980 tras la Revolución Islámica con emblema rojo y caligrafía cúfica."},
        ],
    },
    "eg": {
        "flags": [
            {"svg": "hist/eg-1922.svg", "from": 1922, "to": 1957, "title": "Reino de Egipto", "note": "Fondo verde con luna creciente y tres estrellas blancas."},
            {"svg": "hist/uar-1958.svg", "from": 1958, "to": 1971, "title": "República Árabe Unida", "note": "Tricolor panárabe con dos estrellas verdes."},
            {"svg": "hist/eg-1972.svg", "from": 1972, "to": 1983, "title": "Federación de Repúblicas Árabes", "note": "Llevaba el Halcón de Quraish dorado en el centro."},
            {"svg": "iso/eg.svg", "from": 1984, "to": None, "title": "República Árabe de Egipto", "note": "Incorpora el Águila de Saladino dorada desde 1984."},
        ],
    },
    "ly": {
        "flags": [
            {"svg": "iso/ly.svg", "from": 1951, "to": 1968, "title": "Reino de Libia", "note": "Bandera original de independencia (rojo, negro y verde con media luna)."},
            {"svg": "hist/ly-1969.svg", "from": 1969, "to": 1976, "title": "República Árabe Libia", "note": "Tricolor panárabe tras la llegada de Gadafi al poder."},
            {"svg": "hist/ly-1977.svg", "from": 1977, "to": 2010, "title": "Gran Yamahiriya Árabe Libia", "note": "Única bandera nacional completamente monocroma (verde sólido) de la era moderna."},
            {"svg": "iso/ly.svg", "from": 2011, "to": None, "title": "Libia (restaurada en 2011)", "note": "Recuperó la bandera original de la independencia de 1951."},
        ],
    },
    "ca": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/ca-1868.svg", "from": 1868, "to": 1920, "title": "Canadian Red Ensign (1868)", "note": "Pabellón rojo británico con el escudo de las provincias originales."},
            {"svg": "hist/ca-1921.svg", "from": 1921, "to": 1956, "title": "Canadian Red Ensign (1921)", "note": "Actualizó el escudo con hojas de arce verdes; ondeó en la WWII."},
            {"svg": "hist/ca-1957.svg", "from": 1957, "to": 1964, "title": "Canadian Red Ensign (1957)", "note": "Cambió las hojas de arce del escudo a color rojo."},
            {"svg": "iso/ca.svg", "from": 1965, "to": None, "title": "Hoja de Arce (Maple Leaf)", "note": "Icónica bandera adoptada oficialmente el 15 de febrero de 1965."},
        ],
    },
    "za": {
        "flags": [
            {"svg": "hist/za-1910.svg", "from": 1910, "to": 1927, "title": "Unión Sudafricana (Red Ensign)", "note": "Pabellón rojo con el escudo cuatripartito de la Unión."},
            {"svg": "hist/za-1928.svg", "from": 1928, "to": 1993, "title": "Prinsenvlag (1928–1994)", "note": "Naranja, blanco y azul con tres banderas en miniatura en el centro."},
            {"svg": "iso/za.svg", "from": 1994, "to": None, "title": "Sudáfrica democrática (1994)", "note": "Bandera en «Y» de seis colores simbolizando la convergencia nacional."},
        ],
    },
    "it": {
        "existFrom": 1900,
        "historicalNames": [{"from": 1900, "to": 1945, "nameEs": "Reino de Italia", "nameEn": "Kingdom of Italy"}],
        "flags": [
            {"svg": "hist/it-1861.svg", "from": 1861, "to": 1945, "title": "Reino de Italia (Casa de Saboya)", "note": "Tricolor verde, blanca y roja con el escudo coronado de Saboya."},
            {"svg": "iso/it.svg", "from": 1946, "to": None, "title": "República Italiana", "note": "Retiró el escudo monárquico tras el referéndum republicano de 1946."},
        ],
    },
    "pt": {
        "existFrom": 1900,
        "historicalNames": [{"from": 1900, "to": 1910, "nameEs": "Reino de Portugal", "nameEn": "Kingdom of Portugal"}],
        "flags": [
            {"svg": "hist/pt-1830.svg", "from": 1830, "to": 1910, "title": "Reino de Portugal", "note": "Bicolor azul y blanca de la monarquía constitucional portuguesa."},
            {"svg": "iso/pt.svg", "from": 1911, "to": None, "title": "República Portuguesa", "note": "Verde y roja con la esfera armilar, adoptada tras la revolución de 1910."},
        ],
    },
    "gr": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/gr-1822.svg", "from": 1822, "to": 1969, "title": "Cruz blanca sobre azul", "note": "Bandera terrestre clásica de Grecia durante casi 150 años."},
            {"svg": "hist/gr-1970.svg", "from": 1970, "to": 1974, "title": "Régimen de los Coroneles", "note": "Usó el diseño naval con un tono azul muy oscuro."},
            {"svg": "hist/gr-1822.svg", "from": 1975, "to": 1977, "title": "Restauración democrática (1975–1978)", "note": "Volvió brevemente al diseño clásico de cruz blanca."},
            {"svg": "iso/gr.svg", "from": 1978, "to": None, "title": "Nueve franjas actuales", "note": "Adoptada de forma definitiva en diciembre de 1978."},
        ],
    },
    "hu": {
        "flags": [
            {"svg": "hist/hu-1915.svg", "from": 1915, "to": 1948, "title": "Reino de Hungría (Escudo de los Ángeles)", "note": "Tricolor con la Santa Corona de San Esteban."},
            {"svg": "hist/hu-1949.svg", "from": 1949, "to": 1955, "title": "República Popular de Hungría (Rákosi)", "note": "Añadió el emblema comunista de estilo soviético."},
            {"svg": "hist/hu-1956.svg", "from": 1956, "to": 1956, "title": "Revolución Húngara de 1956", "note": "Los manifestantes recortaron literalmente el emblema comunista dejando un agujero."},
            {"svg": "iso/hu.svg", "from": 1957, "to": None, "title": "Tricolor húngara actual", "note": "Roja, blanca y verde limpia desde 1957."},
        ],
    },
    "ro": {
        "existFrom": 1900,
        "flags": [
            {"svg": "iso/ro.svg", "from": 1867, "to": 1947, "title": "Reino de Rumanía", "note": "Tricolor azul, amarilla y roja."},
            {"svg": "hist/ro-1948.svg", "from": 1948, "to": 1964, "title": "República Popular Rumana", "note": "Incluyó el emblema socialista en la franja amarilla."},
            {"svg": "hist/ro-1965.svg", "from": 1965, "to": 1988, "title": "República Socialista de Rumanía", "note": "Actualizó el escudo con el lema RSR hasta la revolución de 1989."},
            {"svg": "iso/ro.svg", "from": 1989, "to": None, "title": "Rumanía (1989–hoy)", "note": "Retiró el escudo comunista en diciembre de 1989."},
        ],
    },
    "bg": {
        "flags": [
            {"svg": "iso/bg.svg", "from": 1879, "to": 1947, "title": "Reino de Bulgaria", "note": "Tricolor blanca, verde y roja."},
            {"svg": "hist/bg-1948.svg", "from": 1948, "to": 1970, "title": "República Popular de Bulgaria (1948)", "note": "Añadió el escudo estatal en el cantón superior izquierdo."},
            {"svg": "hist/bg-1971.svg", "from": 1971, "to": 1989, "title": "República Popular de Bulgaria (1971)", "note": "Incluyó las fechas 681 y 1944 en el escudo."},
            {"svg": "iso/bg.svg", "from": 1990, "to": None, "title": "República de Bulgaria", "note": "Restauró la tricolor limpia en noviembre de 1990."},
        ],
    },
    "cd": {
        "flags": [
            {"svg": "hist/cd-1960.svg", "from": 1960, "to": 1962, "title": "Congo-Léopoldville (Independencia)", "note": "Estrella amarilla grande y seis estrellas pequeñas a la izquierda."},
            {"svg": "hist/cd-1966.svg", "from": 1963, "to": 1970, "title": "Congo-Kinsasa (1963–1971)", "note": "Introdujo la banda diagonal roja bordeada de amarillo."},
            {"svg": "hist/zr-1971.svg", "from": 1971, "to": 1996, "title": "República de Zaire", "note": "Fondo verde con antorcha flameante bajo Mobutu Sese Seko."},
            {"svg": "hist/cd-1997.svg", "from": 1997, "to": 2005, "title": "RDC (1997–2006)", "note": "Regresó al diseño azul marino con seis estrellas laterales."},
            {"svg": "iso/cd.svg", "from": 2006, "to": None, "title": "República Democrática del Congo", "note": "Azul celeste con banda roja diagonal desde febrero de 2006."},
        ],
    },
    "br": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/br-1889.svg", "from": 1889, "to": 1967, "title": "Brasil (21 estrellas)", "note": "Primera bandera republicana «Ordem e Progresso»."},
            {"svg": "hist/br-1968.svg", "from": 1968, "to": 1991, "title": "Brasil (23 estrellas)", "note": "Añadió estrellas por Acre y el nuevo Distrito Federal."},
            {"svg": "iso/br.svg", "from": 1992, "to": None, "title": "Brasil actual (27 estrellas)", "note": "Representa los 26 estados brasileños y el Distrito Federal desde 1992."},
        ],
    },
    "ve": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/ve-1930.svg", "from": 1930, "to": 2005, "title": "Venezuela (7 estrellas)", "note": "Arco de siete estrellas por las provincias originales de 1811."},
            {"svg": "iso/ve.svg", "from": 2006, "to": None, "title": "Venezuela (8 estrellas)", "note": "Incorporó la octava estrella en marzo de 2006 en honor a Guayana."},
        ],
    },
    "hn": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/hn-1949.svg", "from": 1949, "to": 2021, "title": "Honduras (azul marino clásico)", "note": "Se utilizó durante décadas en azul oscuro."},
            {"svg": "iso/hn.svg", "from": 2022, "to": None, "title": "Honduras (azul turquesa 2022)", "note": "En enero de 2022 recuperó oficialmente el azul turquesa original de 1866."},
        ],
    },
    "kg": {
        "flags": [
            {"svg": "hist/kg-1992.svg", "from": 1992, "to": 2022, "title": "Kirguistán (rayos ondulados)", "note": "Diseño original tras la independencia de la URSS."},
            {"svg": "iso/kg.svg", "from": 2023, "to": None, "title": "Kirguistán (rayos rectos 2023)", "note": "En diciembre de 2023 se enderezaron los 40 rayos solares para que no pareciese un girasol."},
        ],
    },
    "mr": {
        "flags": [
            {"svg": "hist/mr-1959.svg", "from": 1959, "to": 2016, "title": "Mauritania (sin franjas rojas)", "note": "Verde sólido con luna creciente y estrella dorada."},
            {"svg": "iso/mr.svg", "from": 2017, "to": None, "title": "Mauritania (con franjas rojas)", "note": "Añadió dos franjas rojas tras el referéndum de agosto de 2017."},
        ],
    },
    "fr": {
        "existFrom": 1900,
        "flags": [
            {"svg": "iso/fr.svg", "from": 1794, "to": 1975, "title": "Tricolor francesa (azul marino)", "note": "Tono marino tradicional de la República Francesa."},
            {"svg": "hist/fr-1976.svg", "from": 1976, "to": 2019, "title": "Azul claro (era Giscard d'Estaing)", "note": "Aclarada en 1976 para armonizar con la bandera europea."},
            {"svg": "iso/fr.svg", "from": 2020, "to": None, "title": "Retorno al azul marino (2020)", "note": "El Elíseo retomó discretamente el azul marino oscuro tradicional en 2020."},
        ],
    },
    "jp": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/jp-1870.svg", "from": 1870, "to": 1998, "title": "Hinomaru (1870–1999)", "note": "Disco rojo ligeramente desplazado hacia el mástil (1/100) y rojo más oscuro."},
            {"svg": "iso/jp.svg", "from": 1999, "to": None, "title": "Nisshōki actual (1999)", "note": "Centró exactamente el disco solar carmesí por la Ley Nacional de 1999."},
        ],
    },
    "mm": {
        "flags": [
            {"svg": "hist/mm-1948.svg", "from": 1948, "to": 1973, "title": "Unión de Birmania", "note": "Cantón azul con estrella grande y cinco pequeñas."},
            {"svg": "hist/mm-1974.svg", "from": 1974, "to": 2009, "title": "Birmania / Myanmar socialista", "note": "Espiga de arroz y engranaje rodeados de 14 estrellas."},
            {"svg": "iso/mm.svg", "from": 2010, "to": None, "title": "Myanmar (2010–hoy)", "note": "Tricolor amarilla, verde y roja con gran estrella blanca central."},
        ],
    },
    "et": {
        "existFrom": 1900,
        "flags": [
            {"svg": "hist/et-1897.svg", "from": 1897, "to": 1974, "title": "Imperio Etíope (León de Judá)", "note": "Una de las pocas naciones africanas nunca colonizadas; inspiró los colores panafricanos."},
            {"svg": "hist/et-1975.svg", "from": 1975, "to": 1995, "title": "Etiopía socialista (Derg)", "note": "Retiró el León de Judá monárquico."},
            {"svg": "iso/et.svg", "from": 1996, "to": None, "title": "República Democrática Federal de Etiopía", "note": "Disco azul central con pentagrama dorado."},
        ],
    },
    "rw": {
        "flags": [
            {"svg": "hist/rw-1962.svg", "from": 1962, "to": 2000, "title": "Ruanda (con la letra R)", "note": "Añadió una «R» negra gigante para distinguirse de Guinea."},
            {"svg": "iso/rw.svg", "from": 2001, "to": None, "title": "Ruanda actual (2001)", "note": "Rediseñada por completo en azul, amarillo y verde con sol dorado."},
        ],
    },
    "mw": {
        "flags": [
            {"svg": "iso/mw.svg", "from": 1964, "to": 2009, "title": "Malaui (sol naciente)", "note": "Sol rojo naciente sobre franja negra."},
            {"svg": "hist/mw-2010.svg", "from": 2010, "to": 2011, "title": "Malaui (sol blanco completo)", "note": "Cambio controvertido que solo duró 22 meses."},
            {"svg": "iso/mw.svg", "from": 2012, "to": None, "title": "Malaui (restaurada en 2012)", "note": "Volvió oficialmente a su diseño de independencia."},
        ],
    },
    "ls": {
        "flags": [
            {"svg": "hist/ls-1966.svg", "from": 1966, "to": 1986, "title": "Lesoto (1966–1987)", "note": "Azul con sombrero mokorotlo blanco y franjas verde y roja."},
            {"svg": "hist/ls-1987.svg", "from": 1987, "to": 2005, "title": "Lesoto (escudo y lanzas)", "note": "Diseño diagonal blanco, azul y verde con escudo tradicional."},
            {"svg": "iso/ls.svg", "from": 2006, "to": None, "title": "Lesoto actual (2006)", "note": "Franjas horizontales azul, blanca y verde con sombrero mokorotlo negro."},
        ],
    },
    "ge": {
        "flags": [
            {"svg": "hist/ge-1990.svg", "from": 1990, "to": 2003, "title": "Georgia (granate, negro y blanco)", "note": "Recuperó la bandera de la Primera República de 1918."},
            {"svg": "iso/ge.svg", "from": 2004, "to": None, "title": "Bandera de las Cinco Cruces", "note": "Adoptada en enero de 2004 tras la Revolución de las Rosas."},
        ],
    },
    "by": {
        "flags": [
            {"svg": "hist/by-1991.svg", "from": 1991, "to": 1994, "title": "Bielorrusia (blanco-rojo-blanco)", "note": "Bandera histórica adoptada al independizarse de la URSS."},
            {"svg": "iso/by.svg", "from": 1995, "to": None, "title": "Bielorrusia actual (1995)", "note": "Roja y verde con ornamento tradicional rushnyk tras referéndum."},
        ],
    },
    "ba": {
        "flags": [
            {"svg": "hist/ba-1992.svg", "from": 1992, "to": 1997, "title": "República de Bosnia y Herzegovina (Lirios)", "note": "Bandera blanca con el escudo medieval de los lirios dorados."},
            {"svg": "iso/ba.svg", "from": 1998, "to": None, "title": "Bosnia y Herzegovina actual", "note": "Triángulo amarillo y estrellas blancas sobre azul desde 1998."},
        ],
    },
    "me": {
        "flags": [
            {"svg": "hist/me-1993.svg", "from": 1993, "to": 2003, "title": "Montenegro (tricolor 1993)", "note": "Tricolor roja, azul celeste y blanca durante la unión con Serbia."},
            {"svg": "iso/me.svg", "from": 2004, "to": None, "title": "Montenegro actual (2004)", "note": "Bandera roja con borde dorado y águila bicéfala real."},
        ],
    },
    "mk": {
        "flags": [
            {"svg": "hist/mk-1992.svg", "from": 1992, "to": 1994, "title": "Macedonia (Sol de Vergina)", "note": "Estrella de 16 puntas cambiada en 1995 tras acuerdo diplomático con Grecia."},
            {"svg": "iso/mk.svg", "from": 1995, "to": None, "title": "Macedonia del Norte actual", "note": "Sol estilizado de ocho rayos desde octubre de 1995."},
        ],
    },
    "kh": {
        "flags": [
            {"svg": "iso/kh.svg", "from": 1953, "to": 1974, "title": "Reino de Camboya (Angkor Wat)", "note": "Diseño original de independencia."},
            {"svg": "hist/kh-1975.svg", "from": 1975, "to": 1978, "title": "Kampuchea Democrática", "note": "Fondo rojo con silueta amarilla de tres torres bajo los Jemeres Rojos."},
            {"svg": "hist/kh-1979.svg", "from": 1979, "to": 1992, "title": "República Popular de Kampuchea", "note": "Cinco torres doradas sobre fondo rojo."},
            {"svg": "iso/kh.svg", "from": 1993, "to": None, "title": "Reino de Camboya (restaurada)", "note": "Recuperó la bandera azul-roja con Angkor Wat blanco en 1993."},
        ],
    },
    "la": {
        "flags": [
            {"svg": "hist/la-1952.svg", "from": 1952, "to": 1974, "title": "Reino de Laos (Tres elefantes)", "note": "Elefante blanco tricéfalo (Erawan) bajo sombrilla real."},
            {"svg": "iso/la.svg", "from": 1975, "to": None, "title": "República Democrática Popular Lao", "note": "Disco blanco lunar sobre franja azul y bordes rojos desde 1975."},
        ],
    },
    "th": {
        "existFrom": 1900,
        "historicalNames": [{"from": 1900, "to": 1938, "nameEs": "Siam", "nameEn": "Siam"}],
        "flags": [
            {"svg": "hist/th-1855.svg", "from": 1855, "to": 1916, "title": "Reino de Siam (Elefante blanco)", "note": "Bandera roja con un elefante blanco mirando al mástil."},
            {"svg": "iso/th.svg", "from": 1917, "to": None, "title": "Trairanga (Tailandia)", "note": "Adoptada en 1917 con cinco franjas simétricas."},
        ],
    },
    "sd": {
        "flags": [
            {"svg": "hist/sd-1956.svg", "from": 1956, "to": 1969, "title": "Sudán (azul, amarillo y verde)", "note": "Representaba el Nilo, el desierto y la agricultura."},
            {"svg": "iso/sd.svg", "from": 1970, "to": None, "title": "Sudán actual (1970)", "note": "Adoptó los colores panárabes con triángulo verde."},
        ],
    },
    "sc": {
        "flags": [
            {"svg": "hist/sc-1977.svg", "from": 1977, "to": 1995, "title": "Seychelles (ola blanca)", "note": "Roja y verde separadas por una ola blanca sinuosa."},
            {"svg": "iso/sc.svg", "from": 1996, "to": None, "title": "Seychelles (rayos dinámicos)", "note": "Cinco bandas oblicuas en abanico desde 1996."},
        ],
    },
    "km": {
        "flags": [
            {"svg": "hist/km-1978.svg", "from": 1978, "to": 2000, "title": "Comoras (fondo verde)", "note": "Bandera verde con media luna y cuatro estrellas."},
            {"svg": "iso/km.svg", "from": 2001, "to": None, "title": "Unión de las Comoras (2001)", "note": "Cuatro franjas horizontales representando sus cuatro islas."},
        ],
    },
    "ml": {
        "flags": [
            {"svg": "hist/ml-1959.svg", "from": 1959, "to": 1960, "title": "Federación de Malí (símbolo Kanaga)", "note": "Incluía la figura dogón Kanaga antes de separarse de Senegal."},
            {"svg": "iso/ml.svg", "from": 1961, "to": None, "title": "República de Malí", "note": "Tricolor verde, amarilla y roja limpia desde 1961."},
        ],
    },
    "kr": {
        "existFrom": 1900,
        "historicalNames": [{"from": 1900, "to": 1910, "nameEs": "Imperio Coreano", "nameEn": "Korean Empire"}],
        "flags": [
            {"svg": "hist/kr-1882.svg", "from": 1882, "to": 1910, "title": "Imperio Coreano (Taegeukgi clásico)", "note": "Primera versión del Taegeukgi antes de la anexión japonesa de 1910."},
            {"svg": "iso/kr.svg", "from": 1948, "to": None, "title": "República de Corea (Corea del Sur)", "note": "Estandarizada tras la fundación de la República en 1948."},
        ],
    },
    "ru": {
        "existFrom": 1900,
        "historicalNames": [
            {"from": 1900, "to": 1917, "nameEs": "Imperio Ruso", "nameEn": "Russian Empire"},
            {"from": 1918, "to": 1921, "nameEs": "RSFS de Rusia", "nameEn": "Russian SFSR"},
        ],
        "flags": [
            {"svg": "iso/ru.svg", "from": 1896, "to": 1917, "title": "Imperio Ruso", "note": "Tricolor blanca, azul y roja oficializada por Nicolás II."},
            {"svg": "hist/ru-1918.svg", "from": 1918, "to": 1921, "title": "Rusia Soviética (RSFSR 1918)", "note": "Bandera roja con siglas doradas antes de fundarse la URSS en 1922."},
            {"svg": "iso/ru.svg", "from": 1991, "to": None, "title": "Federación Rusa (1991–hoy)", "note": "Restaurada en agosto de 1991 tras la disolución de la URSS."},
        ],
    },
}

# Dissolved / Historical Sovereign States & 15 Soviet Republics
HISTORICAL_ENTITIES = [
    {
        "id": "hist-ussr",
        "nameEs": "Unión Soviética (URSS)",
        "nameEn": "Soviet Union (USSR)",
        "aliases": ["URSS", "USSR", "Unión de Repúblicas Socialistas Soviéticas", "Soviet Union"],
        "capitalEs": "Moscú",
        "continent": "europe",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1922,
        "existTo": 1991,
        "visualGroup": "red-star",
        "colors": ["red", "yellow"],
        "ratio": "2:1",
        "flags": [
            {"svg": "hist/ussr-1923.svg", "from": 1922, "to": 1954, "title": "URSS (1923–1955)", "note": "Primera hoz y martillo oficial de la Unión Soviética."},
            {"svg": "hist/ussr-1955.svg", "from": 1955, "to": 1979, "title": "URSS (1955–1980)", "note": "Rediseño geométrico de la hoz y el martillo sobre rojo oscuro."},
            {"svg": "hist/ussr-1980.svg", "from": 1980, "to": 1991, "title": "URSS (1980–1991)", "note": "Tono rojo más brillante vigente hasta la disolución en diciembre de 1991."},
        ],
        "memberships": [
            {"org": "league-of-nations", "from": 1934, "to": 1939},
            {"org": "ww2-allies", "from": 1941, "to": 1945},
            {"org": "un", "from": 1945, "to": 1991},
            {"org": "warsaw-pact", "from": 1955, "to": 1991},
        ],
    },
    {
        "id": "hist-ddr",
        "nameEs": "Alemania Oriental (RDA)",
        "nameEn": "East Germany (GDR)",
        "aliases": ["RDA", "DDR", "GDR", "República Democrática Alemana", "East Germany"],
        "capitalEs": "Berlín Oriental",
        "continent": "europe",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1949,
        "existTo": 1990,
        "visualGroup": "black-red-gold",
        "colors": ["black", "red", "yellow"],
        "ratio": "5:3",
        "flags": [
            {"svg": "iso/de.svg", "from": 1949, "to": 1958, "title": "RDA (1949–1959)", "note": "Durante su primera década compartió la misma bandera que la RFA."},
            {"svg": "hist/dd-1959.svg", "from": 1959, "to": 1990, "title": "RDA (Martillo y compás)", "note": "Añadió el escudo estatal con martillo, compás y espigas de trigo hasta 1990."},
        ],
        "memberships": [
            {"org": "warsaw-pact", "from": 1955, "to": 1990},
            {"org": "un", "from": 1973, "to": 1990},
        ],
    },
    {
        "id": "hist-austria-hungary",
        "nameEs": "Imperio Austrohúngaro",
        "nameEn": "Austria-Hungary",
        "aliases": ["Austria-Hungría", "Austria-Hungary", "Imperio Austro-Húngaro"],
        "capitalEs": "Viena / Budapest",
        "continent": "europe",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1900,
        "existTo": 1918,
        "visualGroup": "bicolor-rw",
        "colors": ["red", "white", "green"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/ah-1869.svg", "from": 1869, "to": 1918, "title": "Pabellón dual austrohúngaro", "note": "Combina las franjas roja-blanca-roja de Austria con la verde de Hungría y ambos escudos coronados."},
        ],
        "memberships": [
            {"org": "ww1-central", "from": 1914, "to": 1918},
        ],
    },
    {
        "id": "hist-ottoman",
        "nameEs": "Imperio Otomano",
        "nameEn": "Ottoman Empire",
        "aliases": ["Otomano", "Ottoman Empire", "Turquía Otomana"],
        "capitalEs": "Constantinopla",
        "continent": "asia",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1900,
        "existTo": 1922,
        "visualGroup": "crescent",
        "colors": ["red", "white"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/ot-1844.svg", "from": 1844, "to": 1922, "title": "Bandera del Imperio Otomano", "note": "Media luna y estrella blanca sobre rojo; precursora directa de la bandera de Turquía."},
        ],
        "memberships": [
            {"org": "ww1-central", "from": 1914, "to": 1918},
        ],
    },
    {
        "id": "hist-yugoslavia",
        "nameEs": "Yugoslavia",
        "nameEn": "Yugoslavia",
        "historicalNames": [
            {"from": 1918, "to": 1941, "nameEs": "Reino de Yugoslavia", "nameEn": "Kingdom of Yugoslavia"},
            {"from": 1945, "to": 1991, "nameEs": "RFS de Yugoslavia", "nameEn": "SFR Yugoslavia"},
            {"from": 1992, "to": 2005, "nameEs": "Serbia y Montenegro (RF Yugoslavia)", "nameEn": "Serbia and Montenegro"},
        ],
        "aliases": ["RFSY", "Reino de Yugoslavia", "Serbia y Montenegro", "Yugoslavia"],
        "capitalEs": "Belgrado",
        "continent": "europe",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1918,
        "existTo": 2005,
        "visualGroup": "tri-h-rwb",
        "colors": ["blue", "white", "red"],
        "ratio": "2:1",
        "flags": [
            {"svg": "hist/yu-1918.svg", "from": 1918, "to": 1944, "title": "Reino de Yugoslavia", "note": "Tricolor paneslava azul, blanca y roja."},
            {"svg": "hist/yu-1946.svg", "from": 1945, "to": 1991, "title": "RFS de Yugoslavia (Estrella roja)", "note": "Bandera de la federación de Tito con estrella roja bordeada de oro."},
            {"svg": "hist/yu-1992.svg", "from": 1992, "to": 2005, "title": "RF de Yugoslavia / Serbia y Montenegro", "note": "Retiró la estrella roja hasta la independencia de Montenegro en 2006."},
        ],
        "memberships": [
            {"org": "league-of-nations", "from": 1920, "to": 1946},
            {"org": "ww2-allies", "from": 1941, "to": 1945},
            {"org": "un", "from": 1945, "to": 2005},
        ],
    },
    {
        "id": "hist-czechoslovakia",
        "nameEs": "Checoslovaquia",
        "nameEn": "Czechoslovakia",
        "aliases": ["Czechoslovakia", "Checoslovaquia"],
        "capitalEs": "Praga",
        "continent": "europe",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1918,
        "existTo": 1992,
        "visualGroup": "chevron-rwb",
        "colors": ["white", "red", "blue"],
        "ratio": "3:2",
        "flags": [
            {"svg": "iso/cz.svg", "from": 1920, "to": 1992, "title": "República de Checoslovaquia", "note": "Triángulo azul con franjas blanca y roja; hoy conservada por Chequia."},
        ],
        "memberships": [
            {"org": "league-of-nations", "from": 1920, "to": 1946},
            {"org": "ww2-allies", "from": 1939, "to": 1945},
            {"org": "un", "from": 1945, "to": 1992},
            {"org": "warsaw-pact", "from": 1955, "to": 1991},
        ],
    },
    {
        "id": "hist-british-raj",
        "nameEs": "Raj Británico (India Británica)",
        "nameEn": "British Raj",
        "aliases": ["India Británica", "British India", "Raj Británico", "British Raj"],
        "capitalEs": "Nueva Delhi",
        "continent": "asia",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1900,
        "existTo": 1946,
        "visualGroup": "union-jack",
        "colors": ["red", "blue", "white"],
        "ratio": "2:1",
        "flags": [
            {"svg": "hist/raj-1880.svg", "from": 1880, "to": 1946, "title": "Estrella de la India (Raj Británico)", "note": "Bandera civil y colonial que representó a la India británica hasta la partición de 1947."},
        ],
        "memberships": [
            {"org": "league-of-nations", "from": 1920, "to": 1946},
            {"org": "ww1-entente", "from": 1914, "to": 1918},
            {"org": "ww2-allies", "from": 1939, "to": 1945},
        ],
    },
    {
        "id": "hist-rhodesia",
        "nameEs": "Rodesia",
        "nameEn": "Rhodesia",
        "aliases": ["Rhodesia", "Rodesia del Sur"],
        "capitalEs": "Salisbury",
        "continent": "africa",
        "unScope": False,
        "historicalOnly": True,
        "existFrom": 1965,
        "existTo": 1979,
        "visualGroup": "tri-v-gwo",
        "colors": ["green", "white"],
        "ratio": "2:1",
        "flags": [
            {"svg": "hist/rh-1968.svg", "from": 1965, "to": 1979, "title": "República de Rodesia", "note": "Verde-blanco-verde con escudo central; precursora del actual Zimbabue (1980)."},
        ],
        "memberships": [],
    },
    {
        "id": "hist-south-vietnam",
        "nameEs": "Vietnam del Sur",
        "nameEn": "South Vietnam",
        "aliases": ["República de Vietnam", "South Vietnam"],
        "capitalEs": "Saigón",
        "continent": "asia",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1955,
        "existTo": 1975,
        "visualGroup": "pan-african",
        "colors": ["yellow", "red"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/vn-s-1948.svg", "from": 1948, "to": 1975, "title": "República de Vietnam (Vietnam del Sur)", "note": "Tres franjas rojas sobre fondo amarillo hasta la reunificación en 1975."},
        ],
        "memberships": [],
    },
    {
        "id": "hist-north-yemen",
        "nameEs": "Yemen del Norte",
        "nameEn": "North Yemen",
        "aliases": ["República Árabe de Yemen", "North Yemen"],
        "capitalEs": "Saná",
        "continent": "asia",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1962,
        "existTo": 1989,
        "visualGroup": "pan-arab",
        "colors": ["red", "white", "black", "green"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/ye-n-1962.svg", "from": 1962, "to": 1989, "title": "República Árabe de Yemen", "note": "Tricolor panárabe con una estrella verde central hasta la unificación de 1990."},
        ],
        "memberships": [
            {"org": "un", "from": 1962, "to": 1989},
            {"org": "arab-league", "from": 1962, "to": 1989},
        ],
    },
    {
        "id": "hist-south-yemen",
        "nameEs": "Yemen del Sur",
        "nameEn": "South Yemen",
        "aliases": ["República Democrática Popular del Yemen", "South Yemen"],
        "capitalEs": "Adén",
        "continent": "asia",
        "unScope": True,
        "historicalOnly": True,
        "existFrom": 1967,
        "existTo": 1989,
        "visualGroup": "pan-arab",
        "colors": ["red", "white", "black", "blue"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/ye-s-1967.svg", "from": 1967, "to": 1989, "title": "Yemen del Sur", "note": "Triángulo azul celeste con estrella roja hasta la reunificación yemení en 1990."},
        ],
        "memberships": [
            {"org": "un", "from": 1967, "to": 1989},
            {"org": "arab-league", "from": 1967, "to": 1989},
        ],
    },
    {
        "id": "hist-tibet",
        "nameEs": "Tíbet (1916–1951)",
        "nameEn": "Tibet",
        "aliases": ["Tibet", "Tíbet"],
        "capitalEs": "Lhasa",
        "continent": "asia",
        "unScope": False,
        "historicalOnly": True,
        "existFrom": 1916,
        "existTo": 1951,
        "visualGroup": "unique",
        "colors": ["red", "blue", "yellow", "white"],
        "ratio": "3:2",
        "flags": [
            {"svg": "hist/tb-1916.svg", "from": 1916, "to": 1951, "title": "Bandera del León de las Nieves", "note": "Adoptada por el 13.º Dalái Lama como bandera oficial del Tíbet independiente de facto."},
        ],
        "memberships": [],
    },
]

# The 15 Soviet Socialist Republics (active inside `ussr-republics` org 1922-1991!)
SSR_DEFS = [
    ("ssr-ru", "RSFS de Rusia", "Russian SFSR", "Moscú", "europe", 1922, "hist/ssr-ru.svg"),
    ("ssr-ua", "RSS de Ucrania", "Ukrainian SSR", "Kiev", "europe", 1922, "hist/ssr-ua.svg"),
    ("ssr-by", "RSS de Bielorrusia", "Byelorussian SSR", "Minsk", "europe", 1922, "hist/ssr-by.svg"),
    ("ssr-kz", "RSS de Kazajistán", "Kazakh SSR", "Alma-Ata", "asia", 1936, "hist/ssr-kz.svg"),
    ("ssr-uz", "RSS de Uzbekistán", "Uzbek SSR", "Taskent", "asia", 1924, "hist/ssr-uz.svg"),
    ("ssr-ge", "RSS de Georgia", "Georgian SSR", "Tiflis", "asia", 1922, "hist/ssr-ge.svg"),
    ("ssr-az", "RSS de Azerbaiyán", "Azerbaijan SSR", "Bakú", "asia", 1922, "hist/ssr-az.svg"),
    ("ssr-lt", "RSS de Lituania", "Lithuanian SSR", "Vilna", "europe", 1940, "hist/ssr-lt.svg"),
    ("ssr-md", "RSS de Moldavia", "Moldavian SSR", "Chisináu", "europe", 1940, "hist/ssr-md.svg"),
    ("ssr-lv", "RSS de Letonia", "Latvian SSR", "Riga", "europe", 1940, "hist/ssr-lv.svg"),
    ("ssr-kg", "RSS de Kirguistán", "Kirghiz SSR", "Frunze", "asia", 1936, "hist/ssr-kg.svg"),
    ("ssr-tj", "RSS de Tayikistán", "Tajik SSR", "Dusambé", "asia", 1929, "hist/ssr-tj.svg"),
    ("ssr-am", "RSS de Armenia", "Armenian SSR", "Ereván", "asia", 1922, "hist/ssr-am.svg"),
    ("ssr-tm", "RSS de Turkmenistán", "Turkmen SSR", "Asjabad", "asia", 1924, "hist/ssr-tm.svg"),
    ("ssr-ee", "RSS de Estonia", "Estonian SSR", "Tallin", "europe", 1940, "hist/ssr-ee.svg"),
]

for sid, name_es, name_en, cap, cont, start_yr, svg_path in SSR_DEFS:
    HISTORICAL_ENTITIES.append({
        "id": sid,
        "nameEs": name_es,
        "nameEn": name_en,
        "aliases": [name_es.replace("RSS de ", "").replace("RSFS de ", ""), name_en],
        "capitalEs": cap,
        "continent": cont,
        "unScope": False,
        "historicalOnly": True,
        "existFrom": start_yr,
        "existTo": 1991,
        "visualGroup": "red-star",
        "colors": ["red", "yellow", "blue"],
        "ratio": "2:1",
        "flags": [
            {"svg": svg_path, "from": start_yr, "to": 1991, "title": name_es, "note": "República constituyente de la Unión Soviética hasta 1991."},
        ],
        "memberships": [
            {"org": "ussr-republics", "from": start_yr, "to": 1991},
        ],
    })

# Special contemporary entities from the international-law reference doc (SMOM, de facto states, UK nations, micronations)
EXTRA_MODERN_ENTITIES = [
    {
        "id": "smom",
        "nameEs": "Soberana Orden Militar de Malta",
        "nameEn": "Sovereign Military Order of Malta",
        "aliases": ["Orden de Malta", "SMOM", "Orden Soberana Militar de Malta", "Order of Malta"],
        "capitalEs": "Roma (Sede extraterritorial)",
        "continent": "europe",
        "unScope": True,
        "legalStatus": "sui-generis",
        "unObserver": True,
        "existFrom": 1900,
        "existTo": None,
        "visualGroup": "bicolor-rw",
        "colors": ["red", "white"],
        "flags": [
            {
                "svg": "extra/smom.svg",
                "from": 1130,
                "to": None,
                "title": "Bandera de la Soberana Orden Militar de Malta",
                "note": "Entidad sui generis observadora en la ONU sin territorio propio, con relaciones diplomáticas con más de 100 países.",
            }
        ],
        "memberships": [{"org": "un", "from": 1994, "to": None}],
    },
    {
        "id": "abkhazia",
        "nameEs": "Abjasia",
        "nameEn": "Abkhazia",
        "aliases": ["República de Abjasia", "Abkhazia"],
        "capitalEs": "Sujumi",
        "continent": "asia",
        "unScope": False,
        "legalStatus": "limited-recognition",
        "existFrom": 1992,
        "existTo": None,
        "visualGroup": "red-green",
        "colors": ["green", "white", "red"],
        "flags": [
            {
                "svg": "extra/abkhazia.svg",
                "from": 1992,
                "to": None,
                "title": "República de Abjasia",
                "note": "Estado con reconocimiento limitado reclamado por Georgia; palma blanca abierta y siete estrellas.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "south-ossetia",
        "nameEs": "Osetia del Sur",
        "nameEn": "South Ossetia",
        "aliases": ["Alania", "South Ossetia"],
        "capitalEs": "Tsjinvali",
        "continent": "asia",
        "unScope": False,
        "legalStatus": "limited-recognition",
        "existFrom": 1991,
        "existTo": None,
        "visualGroup": "tri-h-rwg",
        "colors": ["white", "red", "yellow"],
        "flags": [
            {
                "svg": "extra/south-ossetia.svg",
                "from": 1991,
                "to": None,
                "title": "República de Osetia del Sur",
                "note": "Estado con reconocimiento limitado reclamado por Georgia; tricolor blanco, rojo y amarillo.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "northern-cyprus",
        "nameEs": "República Turca del Norte de Chipre",
        "nameEn": "Northern Cyprus",
        "aliases": ["Chipre del Norte", "RTNC", "TRNC", "Northern Cyprus"],
        "capitalEs": "Nicosia Norte",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "limited-recognition",
        "existFrom": 1983,
        "existTo": None,
        "visualGroup": "crescent",
        "colors": ["white", "red"],
        "flags": [
            {
                "svg": "extra/northern-cyprus.svg",
                "from": 1984,
                "to": None,
                "title": "República Turca del Norte de Chipre",
                "note": "Estado de facto reconocido únicamente por Turquía; media luna y estrella rojas entre dos franjas.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "somaliland",
        "nameEs": "Somalilandia",
        "nameEn": "Somaliland",
        "aliases": ["República de Somalilandia", "Somaliland"],
        "capitalEs": "Hargeisa",
        "continent": "africa",
        "unScope": False,
        "legalStatus": "limited-recognition",
        "existFrom": 1991,
        "existTo": None,
        "visualGroup": "pan-arab",
        "colors": ["green", "white", "red", "black"],
        "flags": [
            {
                "svg": "extra/somaliland.svg",
                "from": 1996,
                "to": None,
                "title": "República de Somalilandia",
                "note": "Estado independiente de facto desde 1991; reconocido formalmente por Israel en diciembre de 2025.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "transnistria",
        "nameEs": "Transnistria",
        "nameEn": "Transnistria",
        "aliases": ["Pridnestrovia", "Transnistria"],
        "capitalEs": "Tiráspol",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "limited-recognition",
        "existFrom": 1990,
        "existTo": None,
        "visualGroup": "red-star",
        "colors": ["red", "green", "yellow"],
        "flags": [
            {
                "svg": "extra/transnistria.svg",
                "from": 1991,
                "to": None,
                "title": "República Moldava Pridnestroviana",
                "note": "Estado de facto al este de Moldavia sin reconocimiento de miembros de la ONU; conserva la bandera de la RSS de Moldavia.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "gb-sct",
        "nameEs": "Escocia",
        "nameEn": "Scotland",
        "aliases": ["Scotland", "Alba"],
        "capitalEs": "Edimburgo",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "territory",
        "existFrom": 1900,
        "existTo": None,
        "visualGroup": "blue-white-blue",
        "colors": ["blue", "white"],
        "flags": [
            {
                "svg": "iso/gb-sct.svg",
                "from": 1385,
                "to": None,
                "title": "Cruz de San Andrés (Saltire)",
                "note": "País constituyente del Reino Unido; una de las banderas nacionales más antiguas del mundo.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "gb-wls",
        "nameEs": "Gales",
        "nameEn": "Wales",
        "aliases": ["Wales", "Cymru"],
        "capitalEs": "Cardiff",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "territory",
        "existFrom": 1900,
        "existTo": None,
        "visualGroup": "red-green",
        "colors": ["red", "white", "green"],
        "flags": [
            {
                "svg": "iso/gb-wls.svg",
                "from": 1959,
                "to": None,
                "title": "Y Ddraig Goch (El Dragón Rojo)",
                "note": "País constituyente del Reino Unido con el icónico dragón rojo sobre blanco y verde.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "gb-eng",
        "nameEs": "Inglaterra",
        "nameEn": "England",
        "aliases": ["England"],
        "capitalEs": "Londres",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "territory",
        "existFrom": 1900,
        "existTo": None,
        "visualGroup": "bicolor-rw",
        "colors": ["white", "red"],
        "flags": [
            {
                "svg": "iso/gb-eng.svg",
                "from": 1277,
                "to": None,
                "title": "Cruz de San Jorge",
                "note": "País constituyente del Reino Unido; cruz roja centrada sobre campo blanco.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "sealand",
        "nameEs": "Principado de Sealand",
        "nameEn": "Principality of Sealand",
        "aliases": ["Sealand"],
        "capitalEs": "HM Fort Roughs",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "micronation",
        "existFrom": 1967,
        "existTo": None,
        "visualGroup": "bicolor-rw",
        "colors": ["red", "white", "black"],
        "flags": [
            {
                "svg": "extra/sealand.svg",
                "from": 1967,
                "to": None,
                "title": "Principado de Sealand",
                "note": "Micronación autoproclamada en una plataforma militar del mar del Norte; sin estatus legal internacional.",
            }
        ],
        "memberships": [],
    },
    {
        "id": "liberland",
        "nameEs": "Liberland",
        "nameEn": "Liberland",
        "aliases": ["República Libre de Liberland"],
        "capitalEs": "Gornja Siga",
        "continent": "europe",
        "unScope": False,
        "legalStatus": "micronation",
        "existFrom": 2015,
        "existTo": None,
        "visualGroup": "blue-yellow",
        "colors": ["yellow", "black", "blue"],
        "flags": [
            {
                "svg": "extra/liberland.svg",
                "from": 2015,
                "to": None,
                "title": "República Libre de Liberland",
                "note": "Micronación autoproclamada en una franja ribereña entre Croacia y Serbia; sin reconocimiento oficial.",
            }
        ],
        "memberships": [],
    },
]

# Organization definitions
ORGANIZATIONS = [
    {"id": "un", "nameEs": "ONU (Miembros, observadores, libre asociación, Antártida y Orden de Malta)", "shortEs": "ONU", "description": "193 Estados miembros + 2 observadores (Vaticano, Palestina) + 2 libre asociación (Cook, Niue) + Antártida + Orden de Malta.", "from": 1945, "to": None, "category": "global", "badgeColor": "sky"},
    {"id": "league-of-nations", "nameEs": "Sociedad de Naciones", "shortEs": "Soc. Naciones", "description": "Organización internacional precursora de la ONU fundada tras la I Guerra Mundial (1920–1946).", "from": 1920, "to": 1946, "category": "historical", "badgeColor": "amber"},
    {"id": "ussr-republics", "nameEs": "Repúblicas de la URSS", "shortEs": "Repúblicas URSS", "description": "Las 15 Repúblicas Socialistas Soviéticas con sus banderas rojas diferenciadas (1922–1991).", "from": 1922, "to": 1991, "category": "historical", "badgeColor": "rose"},
    {"id": "warsaw-pact", "nameEs": "Pacto de Varsovia", "shortEs": "Pacto Varsovia", "description": "Alianza militar del bloque socialista durante la Guerra Fría (1955–1991).", "from": 1955, "to": 1991, "category": "historical", "badgeColor": "rose"},
    {"id": "ww2-allies", "nameEs": "Aliados (II Guerra Mundial)", "shortEs": "Aliados WWII", "description": "Principales potencias aliadas durante la Segunda Guerra Mundial (1939–1945).", "from": 1939, "to": 1945, "category": "historical", "badgeColor": "emerald"},
    {"id": "ww2-axis", "nameEs": "Potencias del Eje (II Guerra Mundial)", "shortEs": "Eje WWII", "description": "Bloque del Eje durante la Segunda Guerra Mundial (1939–1945).", "from": 1939, "to": 1945, "category": "historical", "badgeColor": "amber"},
    {"id": "ww1-entente", "nameEs": "Triple Entente y Aliados (WWI)", "shortEs": "Entente WWI", "description": "Potencias aliadas en la Primera Guerra Mundial (1914–1918).", "from": 1914, "to": 1918, "category": "historical", "badgeColor": "emerald"},
    {"id": "ww1-central", "nameEs": "Potencias Centrales (WWI)", "shortEs": "Pot. Centrales WWI", "description": "Imperio Alemán, Austrohúngaro, Otomano y Bulgaria (1914–1918).", "from": 1914, "to": 1918, "category": "historical", "badgeColor": "amber"},
    {"id": "eu", "nameEs": "Unión Europea / CEE", "shortEs": "Unión Europea", "description": "Desde los 6 fundadores de 1957 (CEE) hasta los 27 actuales (incluye Reino Unido entre 1973 y 2019).", "from": 1957, "to": None, "category": "regional", "badgeColor": "indigo"},
    {"id": "nato", "nameEs": "OTAN (NATO)", "shortEs": "OTAN", "description": "Alianza Atlántica desde los 12 fundadores de 1949 hasta los 32 miembros actuales.", "from": 1949, "to": None, "category": "regional", "badgeColor": "blue"},
    {"id": "commonwealth", "nameEs": "Mancomunidad de Naciones (Commonwealth)", "shortEs": "Commonwealth", "description": "Asociación voluntaria de 56 países vinculados históricamente al Reino Unido.", "from": 1931, "to": None, "category": "cultural", "badgeColor": "violet"},
    {"id": "arab-league", "nameEs": "Liga Árabe", "shortEs": "Liga Árabe", "description": "Organización regional de Estados árabes de Oriente Medio y el Norte de África (1945–hoy).", "from": 1945, "to": None, "category": "regional", "badgeColor": "emerald"},
    {"id": "african-union", "nameEs": "Unión Africana / OUA", "shortEs": "Unión Africana", "description": "Estados soberanos del continente africano (OUA desde 1963, UA desde 2002).", "from": 1963, "to": None, "category": "regional", "badgeColor": "emerald"},
    {"id": "oas", "nameEs": "Organización de los Estados Americanos (OEA)", "shortEs": "OEA", "description": "Países independientes de América (1948–hoy).", "from": 1948, "to": None, "category": "regional", "badgeColor": "sky"},
    {"id": "mercosur", "nameEs": "Mercosur", "shortEs": "Mercosur", "description": "Bloque económico sudamericano fundado en 1991.", "from": 1991, "to": None, "category": "regional", "badgeColor": "teal"},
    {"id": "asean", "nameEs": "ASEAN (Sudeste Asiático)", "shortEs": "ASEAN", "description": "Asociación de Naciones de Asia Sudoriental fundada en 1967.", "from": 1967, "to": None, "category": "regional", "badgeColor": "cyan"},
    {"id": "opec", "nameEs": "OPEP (OPEC)", "shortEs": "OPEP", "description": "Organización de Países Exportadores de Petróleo fundada en Bagdad en 1960.", "from": 1960, "to": None, "category": "global", "badgeColor": "amber"},
    {"id": "brics", "nameEs": "BRICS+", "shortEs": "BRICS+", "description": "Bloque de economías emergentes (desde los 4 fundadores en 2009 hasta la ampliación de 2024–2025).", "from": 2009, "to": None, "category": "global", "badgeColor": "purple"},
    {"id": "g7", "nameEs": "G7", "shortEs": "G7", "description": "Grupo de las siete mayores economías avanzadas desde 1975.", "from": 1975, "to": None, "category": "global", "badgeColor": "slate"},
    {"id": "hispanic", "nameEs": "Países Hispanohablantes", "shortEs": "Hispanohablantes", "description": "Países y territorios con el español como lengua oficial o mayoritaria.", "from": 1900, "to": None, "category": "cultural", "badgeColor": "orange"},
]

# Exact membership tables (iso2 -> (from, to))
ORG_MEMBERS = {
    "eu": {
        "be": (1957, None), "fr": (1957, None), "de": (1957, None), "it": (1957, None),
        "lu": (1957, None), "nl": (1957, None),
        "dk": (1973, None), "ie": (1973, None), "gb": (1973, 2019),
        "gr": (1981, None), "es": (1986, None), "pt": (1986, None),
        "at": (1995, None), "fi": (1995, None), "se": (1995, None),
        "cy": (2004, None), "cz": (2004, None), "ee": (2004, None), "hu": (2004, None),
        "lv": (2004, None), "lt": (2004, None), "mt": (2004, None), "pl": (2004, None),
        "sk": (2004, None), "si": (2004, None),
        "bg": (2007, None), "ro": (2007, None), "hr": (2013, None),
    },
    "nato": {
        "be": (1949, None), "ca": (1949, None), "dk": (1949, None), "fr": (1949, None),
        "is": (1949, None), "it": (1949, None), "lu": (1949, None), "nl": (1949, None),
        "no": (1949, None), "pt": (1949, None), "gb": (1949, None), "us": (1949, None),
        "gr": (1952, None), "tr": (1952, None), "de": (1955, None), "es": (1982, None),
        "cz": (1999, None), "hu": (1999, None), "pl": (1999, None),
        "bg": (2004, None), "ee": (2004, None), "lv": (2004, None), "lt": (2004, None),
        "ro": (2004, None), "sk": (2004, None), "si": (2004, None),
        "al": (2009, None), "hr": (2009, None), "me": (2017, None), "mk": (2020, None),
        "fi": (2023, None), "se": (2024, None),
    },
    "league-of-nations": {
        "ar": (1920, 1946), "au": (1920, 1946), "be": (1920, 1946), "bo": (1920, 1946),
        "br": (1920, 1926), "ca": (1920, 1946), "cl": (1920, 1938), "cn": (1920, 1946),
        "co": (1920, 1946), "cu": (1920, 1946), "dk": (1920, 1946), "sv": (1920, 1937),
        "fr": (1920, 1946), "gr": (1920, 1946), "gt": (1920, 1936), "ht": (1920, 1942),
        "hn": (1920, 1936), "ir": (1920, 1946), "it": (1920, 1937), "jp": (1920, 1933),
        "lr": (1920, 1946), "nl": (1920, 1946), "nz": (1920, 1946), "ni": (1920, 1936),
        "no": (1920, 1946), "pa": (1920, 1946), "py": (1920, 1935), "pe": (1920, 1939),
        "pl": (1920, 1946), "pt": (1920, 1946), "ro": (1920, 1940), "th": (1920, 1946),
        "za": (1920, 1946), "es": (1920, 1939), "se": (1920, 1946), "ch": (1920, 1946),
        "gb": (1920, 1946), "uy": (1920, 1946), "ve": (1920, 1938),
        "at": (1920, 1938), "bg": (1920, 1946), "cr": (1920, 1925), "fi": (1920, 1946),
        "lu": (1920, 1946), "al": (1920, 1939), "ee": (1921, 1940), "lv": (1921, 1940),
        "lt": (1921, 1940), "hu": (1922, 1939), "ie": (1923, 1946), "et": (1923, 1946),
        "do": (1924, 1946), "de": (1926, 1933), "mx": (1931, 1946), "tr": (1932, 1946),
        "iq": (1932, 1946), "af": (1934, 1946), "ec": (1934, 1946), "eg": (1937, 1946),
    },
    "warsaw-pact": {
        "al": (1955, 1968), "bg": (1955, 1991), "hu": (1955, 1991),
        "pl": (1955, 1991), "ro": (1955, 1991),
    },
    "ww2-allies": {
        "gb": (1939, 1945), "fr": (1939, 1945), "pl": (1939, 1945), "au": (1939, 1945),
        "ca": (1939, 1945), "nz": (1939, 1945), "za": (1939, 1945), "no": (1940, 1945),
        "nl": (1940, 1945), "be": (1940, 1945), "gr": (1940, 1945), "us": (1941, 1945),
        "cn": (1939, 1945), "br": (1942, 1945), "mx": (1942, 1945), "et": (1941, 1945),
    },
    "ww2-axis": {
        "de": (1939, 1945), "it": (1940, 1943), "jp": (1940, 1945),
        "hu": (1940, 1944), "ro": (1940, 1944), "bg": (1941, 1944), "th": (1941, 1945),
    },
    "ww1-entente": {
        "gb": (1914, 1918), "fr": (1914, 1918), "ru": (1914, 1917), "be": (1914, 1918),
        "jp": (1914, 1918), "it": (1915, 1918), "pt": (1916, 1918), "ro": (1916, 1918),
        "us": (1917, 1918), "gr": (1917, 1918), "br": (1917, 1918), "ca": (1914, 1918),
        "au": (1914, 1918), "nz": (1914, 1918), "za": (1914, 1918),
    },
    "ww1-central": {
        "de": (1914, 1918), "bg": (1915, 1918),
    },
    "arab-league": {
        "eg": (1945, None), "iq": (1945, None), "jo": (1946, None), "lb": (1945, None),
        "sa": (1945, None), "sy": (1946, None), "ye": (1990, None), "ly": (1953, None),
        "sd": (1956, None), "ma": (1958, None), "tn": (1958, None), "kw": (1961, None),
        "dz": (1962, None), "bh": (1971, None), "om": (1971, None), "qa": (1971, None),
        "ae": (1971, None), "mr": (1973, None), "so": (1974, None), "ps": (1988, None),
        "dj": (1977, None), "km": (1993, None),
    },
    "asean": {
        "id": (1967, None), "my": (1967, None), "ph": (1967, None), "sg": (1967, None),
        "th": (1967, None), "bn": (1984, None), "vn": (1995, None), "la": (1997, None),
        "mm": (1997, None), "kh": (1999, None), "tl": (2025, None),
    },
    "mercosur": {
        "ar": (1991, None), "br": (1991, None), "py": (1991, None), "uy": (1991, None),
        "ve": (2012, 2016), "bo": (2024, None),
    },
    "opec": {
        "ir": (1960, None), "iq": (1960, None), "kw": (1960, None), "sa": (1960, None),
        "ve": (1960, None), "ly": (1962, None), "ae": (1971, None), "dz": (1969, None),
        "ng": (1971, None), "ga": (1975, None), "cg": (2018, None), "gq": (2017, None),
        "qa": (1961, 2018), "id": (1962, 2008), "ec": (1973, 2019), "ao": (2007, 2023),
    },
    "brics": {
        "br": (2009, None), "ru": (2009, None), "in": (2009, None), "cn": (2009, None),
        "za": (2010, None), "eg": (2024, None), "et": (2024, None), "ir": (2024, None),
        "ae": (2024, None), "id": (2025, None),
    },
    "g7": {
        "us": (1975, None), "gb": (1975, None), "fr": (1975, None), "de": (1975, None),
        "it": (1975, None), "jp": (1975, None), "ca": (1976, None),
    },
    "commonwealth": {
        "gb": (1931, None), "ca": (1931, None), "au": (1931, None), "nz": (1931, None),
        "za": (1931, None), "in": (1947, None), "pk": (1947, None), "lk": (1948, None),
        "gh": (1957, None), "my": (1957, None), "ng": (1960, None), "cy": (1961, None),
        "sl": (1961, None), "tz": (1961, None), "jm": (1962, None), "tt": (1962, None),
        "ug": (1962, None), "ke": (1963, None), "mw": (1964, None), "mt": (1964, None),
        "zm": (1964, None), "gm": (1965, None), "sg": (1965, None), "gy": (1966, None),
        "bw": (1966, None), "ls": (1966, None), "bb": (1966, None), "mu": (1968, None),
        "nr": (1968, None), "sz": (1968, None), "ws": (1970, None), "to": (1970, None),
        "fj": (1970, None), "bd": (1972, None), "bs": (1973, None), "gd": (1974, None),
        "pg": (1975, None), "sc": (1976, None), "sb": (1978, None), "tv": (1978, None),
        "dm": (1978, None), "lc": (1979, None), "ki": (1979, None), "vc": (1979, None),
        "vu": (1980, None), "bz": (1981, None), "ag": (1981, None), "mv": (1982, None),
        "kn": (1983, None), "bn": (1984, None), "na": (1990, None), "cm": (1995, None),
        "mz": (1995, None), "rw": (2009, None), "ga": (2022, None), "tg": (2022, None),
    },
    "hispanic": {
        "es": (1900, None), "mx": (1900, None), "co": (1900, None), "ar": (1900, None),
        "pe": (1900, None), "ve": (1900, None), "cl": (1900, None), "ec": (1900, None),
        "gt": (1900, None), "cu": (1902, None), "bo": (1900, None), "do": (1900, None),
        "hn": (1900, None), "py": (1900, None), "sv": (1900, None), "ni": (1900, None),
        "cr": (1900, None), "pa": (1903, None), "uy": (1900, None), "gq": (1968, None),
        "pr": (1900, None),
    },
}

REGION_MAP = {
    "Europe": "europe",
    "Americas": "americas",
    "Asia": "asia",
    "Africa": "africa",
    "Oceania": "oceania",
    "Antarctic": "antarctica",
}

def extract_svg_aspect_ratio(filepath: str) -> str:
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            head = f.read(1500)
        w = h = None
        vb = re.search(r'viewBox\s*=\s*["\']\s*([0-9eE.+\-]+)[\s,]+([0-9eE.+\-]+)[\s,]+([0-9eE.+\-]+)[\s,]+([0-9eE.+\-]+)\s*["\']', head)
        if vb:
            w = float(vb.group(3))
            h = float(vb.group(4))
        else:
            wm = re.search(r'\bwidth\s*=\s*["\']\s*([0-9.]+)', head)
            hm = re.search(r'\bheight\s*=\s*["\']\s*([0-9.]+)', head)
            if wm and hm:
                w = float(wm.group(1))
                h = float(hm.group(1))
        if not w or not h or h <= 0:
            return "3:2"
        ratio = w / h
        known = [
            (1.0, "1:1"), (1.25, "5:4"), (1.3333, "4:3"), (1.4, "7:5"),
            (1.5, "3:2"), (1.6, "8:5"), (1.6667, "5:3"), (1.75, "7:4"),
            (1.9, "19:10"), (2.0, "2:1"), (2.545, "28:11"), (1.375, "11:8"),
            (1.22, "4:5"),
        ]
        for val, label in known:
            if abs(ratio - val) < 0.035:
                return label
        return f"{ratio:.2f}:1"
    except Exception:
        return "3:2"

def extract_svg_colors(filepath: str) -> list:
    try:
        with open(filepath, "r", encoding="utf-8", errors="ignore") as f:
            raw = f.read(30000).lower()
    except Exception:
        return []
    hexes = re.findall(r'#([0-9a-f]{6})\b', raw)
    found = set()
    for hx in hexes[:80]:
        r = int(hx[0:2], 16)
        g = int(hx[2:4], 16)
        b = int(hx[4:6], 16)
        if r > 220 and g > 220 and b > 220:
            found.add("white")
        elif r < 45 and g < 45 and b < 45:
            found.add("black")
        elif r > 180 and g > 155 and b < 90:
            found.add("yellow")
        elif r > 190 and 80 <= g <= 160 and b < 70:
            found.add("orange")
        elif r > 140 and g < 90 and b < 90:
            found.add("red")
        elif g > 90 and g > r + 25 and g > b + 15:
            found.add("green")
        elif b > 100 and b > r + 25:
            found.add("blue")
    return sorted(found)

def _normalize_svg_for_raster(svg_path: str, out_path: str) -> None:
    with open(svg_path, "r", encoding="utf-8", errors="ignore") as f:
        text = f.read()
    m = re.search(r'<svg\b[^>]*>', text, re.IGNORECASE | re.DOTALL)
    if not m:
        shutil.copy(svg_path, out_path)
        return
    tag = m.group(0)
    vb = re.search(r'viewBox\s*=\s*["\']([^"\']+)["\']', tag, re.IGNORECASE)
    if vb:
        vb_str = vb.group(1).strip()
    else:
        wm = re.search(r'\bwidth\s*=\s*["\']\s*([0-9.]+)', tag, re.IGNORECASE)
        hm = re.search(r'\bheight\s*=\s*["\']\s*([0-9.]+)', tag, re.IGNORECASE)
        vb_str = f"0 0 {wm.group(1)} {hm.group(1)}" if (wm and hm) else "0 0 900 600"
    new_tag = re.sub(
        r'\s+(?:width|height|viewBox|preserveAspectRatio)\s*=\s*["\'][^"\']*["\']',
        '',
        tag,
        flags=re.IGNORECASE,
    )
    new_tag = new_tag[:-1] + f' viewBox="{vb_str}" width="100%" height="100%" preserveAspectRatio="none">'
    with open(out_path, "w", encoding="utf-8") as f:
        f.write(text[:m.start()] + new_tag + text[m.end():])


def _decode_png_rgb(path: str):
    with open(path, "rb") as f:
        data = f.read()
    pos = 8
    w = h = color_type = 0
    idat = bytearray()
    palette = None
    while pos < len(data):
        length = struct.unpack(">I", data[pos:pos + 4])[0]
        ctype = data[pos + 4:pos + 8]
        chunk = data[pos + 8:pos + 8 + length]
        pos += 12 + length
        if ctype == b"IHDR":
            w, h, _, color_type, _, _, _ = struct.unpack(">IIBBBBB", chunk)
        elif ctype == b"PLTE":
            palette = [tuple(chunk[i:i + 3]) for i in range(0, len(chunk), 3)]
        elif ctype == b"IDAT":
            idat.extend(chunk)
        elif ctype == b"IEND":
            break
    raw = zlib.decompress(bytes(idat))
    bpp = {0: 1, 2: 3, 3: 1, 4: 2, 6: 4}[color_type]
    stride = w * bpp
    recon = bytearray(h * stride)
    src = 0
    for y in range(h):
        ftype = raw[src]
        src += 1
        rs = y * stride
        ps = (y - 1) * stride
        for x in range(stride):
            v = raw[src]
            src += 1
            a = recon[rs + x - bpp] if x >= bpp else 0
            b = recon[ps + x] if y > 0 else 0
            c = recon[ps + x - bpp] if (y > 0 and x >= bpp) else 0
            if ftype == 0:
                val = v
            elif ftype == 1:
                val = (v + a) & 255
            elif ftype == 2:
                val = (v + b) & 255
            elif ftype == 3:
                val = (v + ((a + b) >> 1)) & 255
            else:
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                val = (v + pr) & 255
            recon[rs + x] = val
    rgb = []
    for y in range(h):
        row = []
        base = y * stride
        for x in range(w):
            i = base + x * bpp
            if color_type in (2, 6):
                row.append((recon[i], recon[i + 1], recon[i + 2]))
            elif color_type in (0, 4):
                g = recon[i]
                row.append((g, g, g))
            elif color_type == 3:
                row.append(palette[recon[i]])
        rgb.append(row)
    return w, h, rgb


def compute_svg_signatures(svg_rel_paths: list[str]) -> dict[str, str]:
    """Rasterizes every SVG edge-to-edge into a quantized 9x6 RGB perceptual fingerprint (162 hex chars)."""
    if not shutil.which("qlmanage"):
        print("WARN: qlmanage not available; skipping SVG perceptual signature generation.")
        return {}
    tmp = tempfile.mkdtemp(prefix="flags_sig_")
    sigs: dict[str, str] = {}
    try:
        by_sub: dict[str, list[str]] = {}
        for rel in sorted(set(svg_rel_paths)):
            sub = rel.split("/", 1)[0]
            by_sub.setdefault(sub, []).append(rel)
        for sub, rels in by_sub.items():
            in_dir = os.path.join(tmp, f"in_{sub}")
            out_dir = os.path.join(tmp, f"out_{sub}")
            os.makedirs(in_dir, exist_ok=True)
            os.makedirs(out_dir, exist_ok=True)
            pairs = []
            for rel in rels:
                src = os.path.join(ROOT, "public", "flags", rel)
                dst = os.path.join(in_dir, os.path.basename(rel))
                _normalize_svg_for_raster(src, dst)
                pairs.append((rel, dst))
            for i in range(0, len(pairs), 80):
                subprocess.run(
                    ["qlmanage", "-t", "-s", "64", "-o", out_dir, *[p for _, p in pairs[i:i + 80]]],
                    stdout=subprocess.DEVNULL,
                    stderr=subprocess.DEVNULL,
                    check=False,
                )
            for rel, _ in pairs:
                png = os.path.join(out_dir, os.path.basename(rel) + ".png")
                if not os.path.exists(png):
                    continue
                w, h, rgb = _decode_png_rgb(png)
                hex_parts = []
                for gy in range(6):
                    py0 = int(gy * h / 6)
                    py1 = max(py0 + 1, int((gy + 1) * h / 6))
                    for gx in range(9):
                        px0 = int(gx * w / 9)
                        px1 = max(px0 + 1, int((gx + 1) * w / 9))
                        sr = sg = sb = cnt = 0
                        for py in range(py0, py1):
                            for px in range(px0, px1):
                                r, g, b = rgb[py][px]
                                sr += r
                                sg += g
                                sb += b
                                cnt += 1
                        rq = (sr // cnt) >> 4
                        gq = (sg // cnt) >> 4
                        bq = (sb // cnt) >> 4
                        hex_parts.append(f"{rq:x}{gq:x}{bq:x}")
                sigs[rel] = "".join(hex_parts)
    finally:
        shutil.rmtree(tmp, ignore_errors=True)
    return sigs


def main():
    with open(MLEDOZE_PATH, "r", encoding="utf-8") as f:
        mledoze = json.load(f)

    entities = []
    un_count = 0

    for c in mledoze:
        cca2 = (c.get("cca2") or "").lower()
        if not cca2:
            continue
        svg_file = os.path.join(ISO_DIR, f"{cca2}.svg")
        if not os.path.exists(svg_file):
            continue
        region_raw = c.get("region") or ""
        continent = REGION_MAP.get(region_raw)
        if not continent:
            # Skip Antarctica / uninhabited polar regions from quiz pool
            continue

        spa = c.get("translations", {}).get("spa", {})
        name_es = SPANISH_NAME_OVERRIDES.get(cca2) or spa.get("common") or c.get("name", {}).get("common") or cca2.upper()
        name_en = c.get("name", {}).get("common") or name_es
        capitals = c.get("capital") or []
        capital_es = capitals[0] if capitals else ""
        latlng = c.get("latlng")
        if isinstance(latlng, list) and len(latlng) == 2:
            latlng = [round(float(latlng[0]), 2), round(float(latlng[1]), 2)]
        else:
            latlng = None

        # ONU scope per reference doc:
        # 193 UN members + 2 observers (va, ps) + 2 free association (ck, nu) + Antarctica (aq) [+ SMOM added below] = 199!
        is_observer = cca2 in ("va", "ps")
        is_free_assoc = cca2 in ("ck", "nu")
        is_antarctica = cca2 == "aq"
        is_limited = cca2 in ("xk", "tw", "eh")
        is_member = bool(c.get("unMember")) and not is_observer and not is_free_assoc and not is_antarctica and not is_limited
        is_un_scope = is_member or is_observer or is_free_assoc or is_antarctica

        if is_member:
            legal_status = "un-member"
        elif is_observer:
            legal_status = "un-observer"
        elif is_free_assoc:
            legal_status = "free-association"
        elif is_antarctica:
            legal_status = "sui-generis"
        elif is_limited:
            legal_status = "limited-recognition"
        else:
            legal_status = "territory"

        if is_un_scope:
            un_count += 1

        exist_from = INDEPENDENCE_YEAR.get(cca2, 1900)
        if cca2 == "ck":
            exist_from = 1965
        elif cca2 == "nu":
            exist_from = 1974
        hist_cfg = COUNTRY_HISTORIES.get(cca2)
        if hist_cfg and "existFrom" in hist_cfg:
            exist_from = hist_cfg["existFrom"]

        ratio = "1.22:1" if cca2 == "np" else extract_svg_aspect_ratio(svg_file)
        colors = extract_svg_colors(svg_file)

        if hist_cfg and "flags" in hist_cfg:
            flags = []
            for fl in hist_cfg["flags"]:
                full = os.path.join(ROOT, "public", "flags", fl["svg"])
                assert os.path.exists(full), f"Missing SVG: {fl['svg']}"
                flags.append({
                    **fl,
                    "ratio": fl.get("ratio") or extract_svg_aspect_ratio(full),
                })
        else:
            extra_note = None
            if cca2 == "aq":
                extra_note = "Entidad sui generis regulada por el Tratado Antártico de 1959 (reserva natural dedicada a la paz y la ciencia)."
            elif cca2 in ("ck", "nu"):
                extra_note = "Estado soberano en libre asociación con Nueva Zelanda; reconocido como Estado no miembro en agencias de la ONU."
            elif cca2 == "eh":
                extra_note = "República Árabe Saharaui Democrática (RASD); miembro de la Unión Africana con control parcial del Sáhara Occidental."
            flags = [
                {
                    "svg": f"iso/{cca2}.svg",
                    "from": exist_from,
                    "to": None,
                    "title": f"Bandera oficial de {name_es}",
                    **({"note": extra_note} if extra_note else {}),
                    "ratio": ratio,
                }
            ]

        # Build organization memberships with accurate start/end years
        memberships = []
        if is_un_scope:
            un_start = max(1945, exist_from)
            if cca2 in ("ch", "tl"):
                un_start = 2002
            elif cca2 == "va":
                un_start = 1964
            elif cca2 == "ps":
                un_start = 1988
            elif cca2 == "aq":
                un_start = 1959
            elif cca2 in ("es", "it", "pt", "ie", "at", "fi", "hu", "ro", "bg", "al", "jo", "ly", "np", "lk", "kh", "la"):
                un_start = 1955
            elif cca2 in ("jp", "ma", "tn", "sd"):
                un_start = 1956
            elif cca2 == "de":
                un_start = 1973
            elif cca2 in ("kr", "kp"):
                un_start = 1991
            memberships.append({"org": "un", "from": un_start, "to": None})

        # Automatic continental orgs for sovereign states (+ RASD in African Union per reference doc)
        if continent == "africa" and (is_member or cca2 == "eh"):
            au_start = 1982 if cca2 == "eh" else max(1963, exist_from)
            if cca2 == "ma":
                memberships.append({"org": "african-union", "from": 1963, "to": 1983})
                memberships.append({"org": "african-union", "from": 2017, "to": None})
            else:
                memberships.append({"org": "african-union", "from": au_start, "to": None})

        if continent == "americas" and is_member:
            oas_start = max(1948, exist_from)
            if cca2 == "ca":
                oas_start = 1990
            memberships.append({"org": "oas", "from": oas_start, "to": None})

        for org_id, member_map in ORG_MEMBERS.items():
            if cca2 in member_map:
                o_from, o_to = member_map[cca2]
                memberships.append({"org": org_id, "from": o_from, "to": o_to})

        aliases = set(EXTRA_ALIASES.get(cca2, []))
        for alt in (c.get("altSpellings") or []):
            if 2 <= len(alt) <= 32:
                aliases.add(alt)
        if spa.get("official") and spa.get("official") != name_es:
            aliases.add(spa["official"])

        entity = {
            "id": cca2,
            "iso2": cca2,
            "nameEs": name_es,
            "nameEn": name_en,
            "aliases": sorted(aliases),
            "capitalEs": capital_es,
            "continent": continent,
            "subregion": c.get("subregion") or "",
            "latlng": latlng,
            "unScope": is_un_scope,
            "legalStatus": legal_status,
            "existFrom": exist_from,
            "existTo": None,
            "visualGroup": VISUAL_GROUPS.get(cca2, "unique"),
            "colors": colors,
            "ratio": ratio,
            "flags": flags,
            "memberships": memberships,
        }
        if is_observer:
            entity["unObserver"] = True
        if hist_cfg and "historicalNames" in hist_cfg:
            entity["historicalNames"] = hist_cfg["historicalNames"]

        entities.append(entity)

    # Append special modern entities (SMOM, de facto states, UK constituent countries, micronations)
    for ex in EXTRA_MODERN_ENTITIES:
        checked_flags = []
        for fl in ex["flags"]:
            full = os.path.join(ROOT, "public", "flags", fl["svg"])
            assert os.path.exists(full), f"Missing extra SVG: {fl['svg']}"
            checked_flags.append({
                **fl,
                "ratio": fl.get("ratio") or extract_svg_aspect_ratio(full),
            })
        if ex.get("unScope"):
            un_count += 1
        entities.append({
            **ex,
            "ratio": checked_flags[-1]["ratio"],
            "flags": checked_flags,
        })

    # Append dissolved historical states & 15 SSRs (verifying every SVG exists!)
    for he in HISTORICAL_ENTITIES:
        checked_flags = []
        for fl in he["flags"]:
            full = os.path.join(ROOT, "public", "flags", fl["svg"])
            assert os.path.exists(full), f"Missing historical SVG: {fl['svg']}"
            checked_flags.append({
                **fl,
                "ratio": fl.get("ratio") or extract_svg_aspect_ratio(full),
            })
        entities.append({**he, "legalStatus": "historical", "flags": checked_flags})

    entities.sort(key=lambda e: e["nameEs"].lower())

    # Attach curated trapPeers & compute perceptual 9x6 RGB fingerprints for every SVG in dataset
    all_svgs = []
    for e in entities:
        peers = TRAP_PEER_MAP.get(e["id"])
        if peers:
            e["trapPeers"] = peers
        for fl in e["flags"]:
            all_svgs.append(fl["svg"])

    svg_signatures = compute_svg_signatures(all_svgs)
    assert len(svg_signatures) == len(set(all_svgs)), (
        f"Signature mismatch: {len(svg_signatures)} vs {len(set(all_svgs))}"
    )

    dataset = {
        "generatedAt": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "minYear": MIN_YEAR,
        "maxYear": MAX_YEAR,
        "organizations": ORGANIZATIONS,
        "svgSignatures": svg_signatures,
        "entities": entities,
    }

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)

    multi_flag = [e for e in entities if len(e["flags"]) >= 2]
    rich_multi = [e for e in entities if len(e["flags"]) >= 3]
    in_1922 = [
        e for e in entities
        if e["existFrom"] <= 1922 and (e["existTo"] is None or e["existTo"] >= 1922)
        and any(fl["from"] <= 1922 and (fl["to"] is None or fl["to"] >= 1922) for fl in e["flags"])
    ]
    in_1989 = [
        e for e in entities
        if e["existFrom"] <= 1989 and (e["existTo"] is None or e["existTo"] >= 1989)
        and any(fl["from"] <= 1989 and (fl["to"] is None or fl["to"] >= 1989) for fl in e["flags"])
    ]
    print(f"DATASET_WRITTEN: {OUT_PATH} ({os.path.getsize(OUT_PATH) / 1024:.1f} KB)")
    print(f"TOTAL_ENTITIES: {len(entities)} | UN_PLUS_OBSERVERS: {un_count} | ORGS: {len(ORGANIZATIONS)}")
    print(f"MULTI_FLAG_COUNTRIES (2+): {len(multi_flag)} | RICH (3+): {len(rich_multi)}")
    print(f"ACTIVE_IN_1922: {len(in_1922)} | ACTIVE_IN_1989: {len(in_1989)}")

if __name__ == "__main__":
    main()
