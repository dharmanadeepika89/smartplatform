"""Skill Gap Analysis service comparing student skills against target opportunities."""
from collections import Counter

LEARNING_ROADMAP = {
    "python": {
        "category": "Programming",
        "est_hours": 18,
        "topics": ["Data structures & OOP", "File I/O & virtual environments", "NumPy & Pandas basics", "REST scripting with requests"],
        "project": "Build a CLI expense & deadline tracker in Python.",
    },
    "javascript": {
        "category": "Frontend / Full-Stack",
        "est_hours": 20,
        "topics": ["ES6+ syntax & closures", "Promises & async/await", "DOM manipulation & Fetch API", "State management patterns"],
        "project": "Create a filterable opportunity bookmarking web app.",
    },
    "react": {
        "category": "Frontend",
        "est_hours": 22,
        "topics": ["Components, props & JSX", "Hooks (useState, useEffect, useMemo)", "Client-side routing", "API integration & forms"],
        "project": "Build a responsive student dashboard with search & filters.",
    },
    "sql": {
        "category": "Data & Backend",
        "est_hours": 14,
        "topics": ["SELECT, JOIN & GROUP BY", "Subqueries & CTEs", "Indexing & query plans", "Schema normalization"],
        "project": "Design and query a relational database for applications & deadlines.",
    },
    "machine learning": {
        "category": "AI / ML",
        "est_hours": 28,
        "topics": ["Supervised vs unsupervised learning", "Feature engineering & scaling", "Train/val split & cross-validation", "Scikit-learn pipelines"],
        "project": "Train a TF-IDF + cosine similarity recommender system.",
    },
    "scikit-learn": {
        "category": "AI / ML",
        "est_hours": 16,
        "topics": ["TfidfVectorizer & pipelines", "Classification & regression metrics", "Hyperparameter tuning", "Model serialization"],
        "project": "Compare Logistic Regression vs Random Forest on a student dataset.",
    },
    "flask": {
        "category": "Backend",
        "est_hours": 14,
        "topics": ["Blueprints & REST routing", "Request validation & CORS", "Auth tokens & error handling", "Deploying with Gunicorn"],
        "project": "Create a REST API with authentication and SQLite persistence.",
    },
    "docker": {
        "category": "Cloud & DevOps",
        "est_hours": 12,
        "topics": ["Dockerfile & multi-stage builds", "Images, containers & volumes", "Docker Compose networking", "Environment secrets"],
        "project": "Containerize a Flask API and React frontend.",
    },
    "git": {
        "category": "Engineering Foundations",
        "est_hours": 6,
        "topics": ["Branching & merging", "Pull requests & code reviews", "Rebasing & conflict resolution", "Commit hygiene"],
        "project": "Collaborate on a feature branch workflow with PR reviews.",
    },
    "data structures": {
        "category": "CS Fundamentals",
        "est_hours": 30,
        "topics": ["Arrays, hash maps & stacks/queues", "Trees, heaps & graphs", "Sliding window & two pointers", "Time/space complexity analysis"],
        "project": "Solve 30 core interview problems grouped by pattern.",
    },
    "figma": {
        "category": "UI/UX Design",
        "est_hours": 12,
        "topics": ["Auto-layout & constraints", "Component libraries & tokens", "Interactive prototyping", "WCAG accessibility contrast"],
        "project": "Design a responsive 4-screen mobile career app prototype.",
    },
    "firebase": {
        "category": "Cloud & Backend",
        "est_hours": 12,
        "topics": ["Firestore collections & security rules", "Firebase Auth email/Google flow", "Cloud Messaging basics", "Hosting & indexes"],
        "project": "Wire up Firestore persistence and real-time listeners.",
    },
    "typescript": {
        "category": "Frontend / Full-Stack",
        "est_hours": 14,
        "topics": ["Types, interfaces & unions", "Generics & utility types", "Typing React props & hooks", "Strict mode configuration"],
        "project": "Migrate a JavaScript API client and forms to TypeScript.",
    },
    "power bi": {
        "category": "Analytics",
        "est_hours": 12,
        "topics": ["Power Query data cleaning", "DAX measures & relationships", "Interactive KPI dashboards", "Storytelling with charts"],
        "project": "Publish a campus placement trends dashboard.",
    },
    "communication": {
        "category": "Soft Skills",
        "est_hours": 8,
        "topics": ["STAR behavioral storytelling", "Concise technical writing", "Pitch deck structuring", "Mock interview feedback"],
        "project": "Record a 2-minute project demo pitch and refine clarity.",
    },
    "aws": {
        "category": "Cloud & DevOps",
        "est_hours": 18,
        "topics": ["IAM least-privilege roles", "EC2, S3 & Lambda basics", "CloudWatch monitoring", "VPC & security groups"],
        "project": "Host a static frontend on S3 and an API behind Lambda.",
    },
    "node.js": {
        "category": "Backend",
        "est_hours": 16,
        "topics": ["Express routing & middleware", "Async I/O & error handling", "JWT authentication", "REST API testing"],
        "project": "Build an authenticated task tracker REST service.",
    },
    "tableau": {
        "category": "Analytics",
        "est_hours": 12,
        "topics": ["Calculated fields & filters", "Interactive dashboards", "Blending datasets", "Visual hierarchy"],
        "project": "Build a scholarship distribution explorer.",
    },
    "natural language processing": {
        "category": "AI / ML",
        "est_hours": 20,
        "topics": ["Tokenization & TF-IDF", "Embeddings & semantic search", "Text classification", "Evaluation metrics (F1/AUC)"],
        "project": "Build a resume-to-job description keyword analyzer.",
    },
    "cybersecurity": {
        "category": "Security",
        "est_hours": 18,
        "topics": ["OWASP Top 10 vulnerabilities", "Auth & session hardening", "Network fundamentals", "Secure coding practices"],
        "project": "Audit a sample web app for XSS, CSRF, and injection risks.",
    },
    "research writing": {
        "category": "Academic & Scholarship",
        "est_hours": 10,
        "topics": ["Statement of Purpose structure", "Literature synthesis", "Quantifying project impact", "Proofreading & citations"],
        "project": "Draft a reusable scholarship SOP and project abstract.",
    },
}


def _norm(val: str) -> str:
    return (val or "").strip().lower()


def _topic_for_skill(skill_name: str) -> dict:
    key = _norm(skill_name)
    if key in LEARNING_ROADMAP:
        return LEARNING_ROADMAP[key]
    for map_key, info in LEARNING_ROADMAP.items():
        if map_key in key or key in map_key:
            return info
    return {
        "category": "Specialized Skill",
        "est_hours": 10,
        "topics": [
            f"Core concepts & fundamentals of {skill_name}",
            f"Hands-on mini exercises using {skill_name}",
            f"Common best practices & pitfalls in {skill_name}",
            f"Portfolio example demonstrating {skill_name}",
        ],
        "project": f"Complete a small real-world project applying {skill_name}.",
    }


def _has_skill(student_skills_norm: set[str], skill: str) -> bool:
    sn = _norm(skill)
    return sn in student_skills_norm or any(sn in st or st in sn for st in student_skills_norm)


def analyze_skill_gaps(profile: dict, opportunities: list[dict], target_opportunity: dict | None = None, category: str = "") -> dict:
    student_skills = [s.strip() for s in (profile.get("skills") or []) if s.strip()]
    student_skills_norm = {_norm(s) for s in student_skills}
    completed_topics = set(profile.get("completed_learning_skills") or [])

    if target_opportunity:
        scope_label = f"{target_opportunity.get('title')} ({target_opportunity.get('organization')})"
        pool = [target_opportunity]
    elif category and category.lower() != "all":
        pool = [o for o in opportunities if _norm(o.get("category")) == _norm(category) and o.get("verification_status") != "expired"]
        scope_label = f"{category} Opportunities"
    else:
        pool = [o for o in opportunities if o.get("verification_status") != "expired"]
        scope_label = "All Active Opportunities"

    demand_counter = Counter()
    canonical_name = {}
    for opp in pool:
        for sk in (opp.get("required_skills") or []):
            k = _norm(sk)
            if not k:
                continue
            demand_counter[k] += 2  # weight required skills higher
            canonical_name.setdefault(k, sk)
        for sk in (opp.get("preferred_skills") or []):
            k = _norm(sk)
            if not k:
                continue
            demand_counter[k] += 1
            canonical_name.setdefault(k, sk)

    matched_skills = []
    missing_skills = []
    for k, weight in demand_counter.most_common():
        name = canonical_name[k]
        opp_count = sum(
            1
            for opp in pool
            if any(_norm(s) == k for s in (opp.get("required_skills") or []) + (opp.get("preferred_skills") or []))
        )
        req_count = sum(1 for opp in pool if any(_norm(s) == k for s in (opp.get("required_skills") or [])))
        if _has_skill(student_skills_norm, name):
            matched_skills.append({
                "skill": name,
                "demand_score": weight,
                "opportunity_count": opp_count,
                "required_by": req_count,
                "status": "acquired",
            })
        else:
            info = _topic_for_skill(name)
            priority = "High" if req_count >= 2 or (target_opportunity and req_count >= 1) else ("Medium" if req_count == 1 else "Low")
            missing_skills.append({
                "skill": name,
                "demand_score": weight,
                "opportunity_count": opp_count,
                "required_by": req_count,
                "priority": priority,
                "completed": _norm(name) in {_norm(c) for c in completed_topics},
                "category": info["category"],
                "est_hours": info["est_hours"],
                "learning_topics": info["topics"],
                "practice_project": info["project"],
            })

    total_tracked = len(matched_skills) + len(missing_skills)
    progress_percent = round((len(matched_skills) / total_tracked) * 100) if total_tracked else 100

    # Target-specific checklist if analyzing one opportunity
    target_breakdown = None
    if target_opportunity:
        req = target_opportunity.get("required_skills") or []
        pref = target_opportunity.get("preferred_skills") or []
        target_breakdown = {
            "required_matched": [s for s in req if _has_skill(student_skills_norm, s)],
            "required_missing": [s for s in req if not _has_skill(student_skills_norm, s)],
            "preferred_matched": [s for s in pref if _has_skill(student_skills_norm, s)],
            "preferred_missing": [s for s in pref if not _has_skill(student_skills_norm, s)],
        }

    return {
        "scope": scope_label,
        "opportunities_analyzed": len(pool),
        "student_skills": student_skills,
        "progress_percent": progress_percent,
        "total_skills_evaluated": total_tracked,
        "matched_count": len(matched_skills),
        "missing_count": len(missing_skills),
        "matched_skills": matched_skills,
        "missing_skills": missing_skills[:16],
        "target_breakdown": target_breakdown,
    }
