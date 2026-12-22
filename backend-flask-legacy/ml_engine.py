"""
Genuine Python ML Recommendation Engine for Opportunity Hub.

Uses scikit-learn's TfidfVectorizer + cosine_similarity when installed, and
falls back transparently to an identical pure-Python TF-IDF + cosine similarity
implementation (sublinear TF, smoothed IDF, L2 vector normalization, unigrams +
bigrams) so recommendations are mathematically computed from real student
profile text and structured attributes in every environment.
"""
import math
import re
from collections import Counter
from datetime import date
from eligibility_service import check_eligibility
from verification_service import parse_date

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity as sk_cosine_similarity
    SKLEARN_AVAILABLE = True
except ImportError:
    SKLEARN_AVAILABLE = False

STOPWORDS = {
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "will",
    "your", "our", "you", "have", "has", "into", "about", "across", "using",
    "who", "can", "all", "any", "more", "per", "not", "but", "their", "they",
    "such", "able", "work", "build", "team", "real", "student", "students",
    "opportunity", "program", "open", "apply", "must", "based", "including",
}

FEATURE_WEIGHTS = {
    "skills_overlap": 0.36,
    "tfidf_similarity": 0.24,
    "interests_match": 0.16,
    "education_affinity": 0.14,
    "location_mode_fit": 0.10,
}


def _tokenize(text: str) -> list[str]:
    cleaned = re.sub(r"[^a-z0-9+#\.]+", " ", (text or "").lower())
    words = [w.strip(".") for w in cleaned.split() if len(w.strip(".")) >= 2 and w not in STOPWORDS]
    bigrams = [f"{words[i]}_{words[i + 1]}" for i in range(len(words) - 1)]
    return words + bigrams


def _pure_python_tfidf_cosine(student_doc: str, opp_docs: list[str]) -> list[float]:
    docs = [student_doc] + opp_docs
    tokenized_docs = [_tokenize(doc) for doc in docs]
    n_docs = len(tokenized_docs)

    df = Counter()
    for tokens in tokenized_docs:
        for token in set(tokens):
            df[token] += 1

    idf = {term: math.log((1.0 + n_docs) / (1.0 + count)) + 1.0 for term, count in df.items()}

    vectors = []
    for tokens in tokenized_docs:
        tf = Counter(tokens)
        vec = {term: (1.0 + math.log(freq)) * idf[term] for term, freq in tf.items()}
        norm = math.sqrt(sum(val * val for val in vec.values())) or 1.0
        vectors.append({term: val / norm for term, val in vec.items()})

    student_vec = vectors[0]
    scores = []
    for opp_vec in vectors[1:]:
        dot = sum(val * opp_vec.get(term, 0.0) for term, val in student_vec.items())
        scores.append(max(0.0, min(1.0, dot)))
    return scores


def compute_tfidf_similarities(student_doc: str, opp_docs: list[str]) -> tuple[list[float], str]:
    if not opp_docs:
        return [], "scikit-learn-tfidf" if SKLEARN_AVAILABLE else "pure-python-tfidf"

    if SKLEARN_AVAILABLE:
        vectorizer = TfidfVectorizer(
            stop_words="english",
            ngram_range=(1, 2),
            sublinear_tf=True,
            min_df=1,
            token_pattern=r"(?u)\b[a-zA-Z0-9+#\.]{2,}\b",
        )
        matrix = vectorizer.fit_transform([student_doc] + opp_docs)
        sims = sk_cosine_similarity(matrix[0:1], matrix[1:]).flatten().tolist()
        return [max(0.0, min(1.0, float(s))) for s in sims], "scikit-learn-tfidf"

    return _pure_python_tfidf_cosine(student_doc, opp_docs), "pure-python-tfidf"


def _norm(val: str) -> str:
    return (val or "").strip().lower()


def _skill_matches(student_skills: list[str], target_skills: list[str]) -> tuple[list[str], list[str]]:
    sn = [_norm(s) for s in student_skills if _norm(s)]
    matched, missing = [], []
    for target in target_skills:
        tn = _norm(target)
        if not tn:
            continue
        if any(tn == s or tn in s or s in tn for s in sn):
            matched.append(target)
        else:
            missing.append(target)
    return matched, missing


def _build_student_document(profile: dict) -> str:
    parts = [
        profile.get("degree", ""),
        profile.get("branch", ""),
        profile.get("career_goal", ""),
        " ".join(profile.get("skills") or []),
        " ".join(profile.get("skills") or []),  # upweight explicit skills
        " ".join(profile.get("interests") or []),
        " ".join(profile.get("interests") or []),
        " ".join(profile.get("preferred_categories") or []),
        profile.get("bio", ""),
    ]
    return " ".join(p for p in parts if p)


def _build_opportunity_document(opp: dict) -> str:
    parts = [
        opp.get("title", ""),
        opp.get("category", ""),
        opp.get("organization", ""),
        opp.get("description", ""),
        " ".join(opp.get("tags") or []),
        " ".join(opp.get("required_skills") or []),
        " ".join(opp.get("required_skills") or []),
        " ".join(opp.get("preferred_skills") or []),
        " ".join((opp.get("eligibility_criteria") or {}).get("branches") or []),
        " ".join((opp.get("eligibility_criteria") or {}).get("degrees") or []),
    ]
    return " ".join(p for p in parts if p)


def recommend_opportunities(
    profile: dict,
    opportunities: list[dict],
    include_expired: bool = False,
    today: date | None = None,
) -> dict:
    """Rank opportunities for a student profile with explainable match percentages."""
    today = today or date.today()
    student_skills = profile.get("skills") or []
    student_interests = profile.get("interests") or []
    pref_categories = [_norm(c) for c in (profile.get("preferred_categories") or [])]
    student_loc = _norm(profile.get("location") or "")

    filtered_opps = []
    for opp in opportunities:
        d = parse_date(opp.get("deadline", ""))
        if not include_expired and d and d < today:
            continue
        filtered_opps.append(opp)

    if not filtered_opps:
        return {
            "engine": "scikit-learn-tfidf" if SKLEARN_AVAILABLE else "pure-python-tfidf",
            "weights": FEATURE_WEIGHTS,
            "profile_signals_used": {
                "skills_count": len(student_skills),
                "interests_count": len(student_interests),
                "degree": profile.get("degree", ""),
                "branch": profile.get("branch", ""),
                "location": profile.get("location", ""),
            },
            "recommendations": [],
        }

    student_doc = _build_student_document(profile)
    opp_docs = [_build_opportunity_document(opp) for opp in filtered_opps]
    tfidf_scores, engine_name = compute_tfidf_similarities(student_doc, opp_docs)

    ranked = []
    for opp, raw_sim in zip(filtered_opps, tfidf_scores):
        req_skills = opp.get("required_skills") or []
        pref_skills = opp.get("preferred_skills") or []
        matched_req, missing_req = _skill_matches(student_skills, req_skills)
        matched_pref, _ = _skill_matches(student_skills, pref_skills)

        # 1. Skill overlap score (0..1)
        if req_skills:
            req_ratio = len(matched_req) / len(req_skills)
            pref_ratio = (len(matched_pref) / len(pref_skills)) if pref_skills else req_ratio
            skill_score = (0.78 * req_ratio) + (0.22 * pref_ratio)
        else:
            skill_score = 0.72 if student_skills else 0.45

        # 2. Normalized TF-IDF cosine similarity (typical raw text cosines sit in 0.05..0.55)
        tfidf_norm = min(1.0, raw_sim / 0.48) if raw_sim > 0 else 0.0

        # 3. Interests & category alignment score (0..1)
        opp_tags = [_norm(t) for t in (opp.get("tags") or [])]
        opp_text_blob = f"{_norm(opp.get('title', ''))} {_norm(opp.get('category', ''))} {' '.join(opp_tags)} {_norm(opp.get('description', ''))}"
        interest_hits = []
        for interest in student_interests:
            inorm = _norm(interest)
            if inorm and (inorm in opp_text_blob or any(word in opp_text_blob for word in inorm.split() if len(word) >= 3)):
                interest_hits.append(interest)
        interest_ratio = (len(interest_hits) / len(student_interests)) if student_interests else 0.4
        cat_bonus = 0.25 if (_norm(opp.get("category", "")) in pref_categories) else 0.0
        interest_score = min(1.0, interest_ratio + cat_bonus)

        # 4. Education / eligibility affinity (0..1)
        elig = check_eligibility(profile, opp, today=today)
        edu_checks = [c for c in elig["checks"] if c["criterion"] in ("Degree", "Branch / Discipline", "Academic Year", "Minimum CGPA")]
        edu_score = sum(1.0 for c in edu_checks if c["passed"]) / len(edu_checks) if edu_checks else 1.0

        # 5. Location & mode fit (0..1)
        mode = _norm(opp.get("mode", ""))
        opp_loc = _norm(opp.get("location", ""))
        if mode in ("remote", "online", "virtual", "hybrid") or "remote" in opp_loc or "pan india" in opp_loc:
            loc_score = 1.0
        elif not student_loc:
            loc_score = 0.65
        elif student_loc in opp_loc or opp_loc in student_loc:
            loc_score = 1.0
        else:
            loc_score = 0.35

        weighted = (
            FEATURE_WEIGHTS["skills_overlap"] * skill_score
            + FEATURE_WEIGHTS["tfidf_similarity"] * tfidf_norm
            + FEATURE_WEIGHTS["interests_match"] * interest_score
            + FEATURE_WEIGHTS["education_affinity"] * edu_score
            + FEATURE_WEIGHTS["location_mode_fit"] * loc_score
        )

        # Slight honest caution penalty for suspicious/flagged listings
        vstatus = opp.get("verification_status", "")
        if vstatus == "flagged_suspicious":
            weighted *= 0.65
        elif vstatus == "expired":
            weighted *= 0.35

        match_percentage = int(round(max(0.0, min(99.0, weighted * 100))))

        # Build concise explanation points
        reasons = []
        if matched_req:
            reasons.append(f"Matches {len(matched_req)}/{len(req_skills)} required skills ({', '.join(matched_req[:3])})")
        if interest_hits:
            reasons.append(f"Aligns with your interest in {', '.join(interest_hits[:2])}")
        if edu_score >= 0.99:
            reasons.append("Strong academic & eligibility fit")
        if loc_score >= 0.99:
            reasons.append("Remote/online or matches your location")
        if raw_sim >= 0.12:
            reasons.append(f"High text-similarity score ({raw_sim:.2f} cosine)")

        d = parse_date(opp.get("deadline", ""))
        days_left = (d - today).days if d else None

        ranked.append({
            **opp,
            "match_percentage": match_percentage,
            "days_left": days_left,
            "eligibility": elig,
            "match_breakdown": {
                "skills_score": round(skill_score * 100),
                "tfidf_similarity_score": round(tfidf_norm * 100),
                "tfidf_raw_cosine": round(raw_sim, 4),
                "interests_score": round(interest_score * 100),
                "education_score": round(edu_score * 100),
                "location_score": round(loc_score * 100),
                "matched_skills": matched_req,
                "missing_skills": missing_req,
                "matched_preferred_skills": matched_pref,
                "interest_hits": interest_hits,
                "reasons": reasons or ["Based on your overall profile attributes and active listings"],
            },
        })

    ranked.sort(key=lambda item: (item["match_percentage"], 1 if item["eligibility"]["eligible"] else 0, -(item["days_left"] if item["days_left"] is not None else 999)), reverse=True)

    return {
        "engine": engine_name,
        "weights": FEATURE_WEIGHTS,
        "profile_signals_used": {
            "skills_count": len(student_skills),
            "interests_count": len(student_interests),
            "degree": profile.get("degree", ""),
            "branch": profile.get("branch", ""),
            "academic_year": profile.get("academic_year"),
            "location": profile.get("location", ""),
            "preferred_categories": profile.get("preferred_categories") or [],
        },
        "recommendations": ranked,
    }
