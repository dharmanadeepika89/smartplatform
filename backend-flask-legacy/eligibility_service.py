from datetime import date
from verification_service import parse_date


def _norm(value: str) -> str:
    return (value or "").strip().lower()


def _norm_list(values) -> list[str]:
    if not values:
        return []
    if isinstance(values, str):
        return [v.strip() for v in values.split(",") if v.strip()]
    return [str(v).strip() for v in values if str(v).strip()]


def _match_flexible(student_val: str, allowed_list: list[str]) -> bool:
    if not allowed_list:
        return True
    s = _norm(student_val)
    if not s:
        return False
    allowed_norm = [_norm(a) for a in allowed_list]
    if "any" in allowed_norm or "all" in allowed_norm:
        return True
    for a in allowed_norm:
        if a == s or a in s or s in a:
            return True
    return False


def check_eligibility(profile: dict, opportunity: dict, today: date | None = None) -> dict:
    """Compare student profile against opportunity requirements with itemized explanations."""
    today = today or date.today()
    reqs = opportunity.get("eligibility_criteria") or {}
    checks = []
    missing_requirements = []

    # 1. Deadline check
    deadline_date = parse_date(opportunity.get("deadline", ""))
    deadline_ok = True
    if deadline_date and deadline_date < today:
        deadline_ok = False
        days_ago = (today - deadline_date).days
        detail = f"Application closed on {deadline_date.isoformat()} ({days_ago} day(s) ago)."
        missing_requirements.append("Active application window (this opportunity has expired)")
    elif deadline_date:
        days_left = (deadline_date - today).days
        detail = f"Open until {deadline_date.isoformat()} ({days_left} day(s) remaining)."
    else:
        detail = "Deadline date not specified."
    checks.append({
        "criterion": "Application Deadline",
        "required": opportunity.get("deadline") or "Active",
        "student_value": today.isoformat(),
        "passed": deadline_ok,
        "severity": "hard",
        "explanation": detail,
    })

    # 2. Degree check
    allowed_degrees = _norm_list(reqs.get("degrees"))
    student_degree = profile.get("degree") or ""
    degree_ok = _match_flexible(student_degree, allowed_degrees)
    if not degree_ok:
        req_text = ", ".join(allowed_degrees) if allowed_degrees else "Any"
        missing_requirements.append(f"Degree must be one of: {req_text}")
        explanation = f"Your degree ({student_degree or 'Not set'}) does not match required degree(s): {req_text}."
    else:
        explanation = f"Matches allowed degree(s): {', '.join(allowed_degrees) if allowed_degrees else 'Any'}."
    checks.append({
        "criterion": "Degree",
        "required": ", ".join(allowed_degrees) if allowed_degrees else "Any Degree",
        "student_value": student_degree or "Not specified",
        "passed": degree_ok,
        "severity": "hard",
        "explanation": explanation,
    })

    # 3. Branch / Major check
    allowed_branches = _norm_list(reqs.get("branches"))
    student_branch = profile.get("branch") or ""
    branch_ok = _match_flexible(student_branch, allowed_branches)
    if not branch_ok:
        req_text = ", ".join(allowed_branches)
        missing_requirements.append(f"Branch/major must be one of: {req_text}")
        explanation = f"Your branch ({student_branch or 'Not set'}) is outside the listed branches: {req_text}."
    else:
        explanation = f"Matches eligible branch/major ({', '.join(allowed_branches) if allowed_branches else 'All branches'})."
    checks.append({
        "criterion": "Branch / Discipline",
        "required": ", ".join(allowed_branches) if allowed_branches else "All Branches",
        "student_value": student_branch or "Not specified",
        "passed": branch_ok,
        "severity": "hard",
        "explanation": explanation,
    })

    # 4. Academic Year check
    min_year = reqs.get("min_year")
    max_year = reqs.get("max_year")
    student_year_raw = profile.get("academic_year")
    try:
        student_year = int(student_year_raw) if student_year_raw not in (None, "", 0) else None
    except (ValueError, TypeError):
        student_year = None

    year_ok = True
    req_year_label = "Any Year"
    if min_year is not None or max_year is not None:
        lo = int(min_year or 1)
        hi = int(max_year or 5)
        req_year_label = f"Year {lo}–{hi}" if lo != hi else f"Year {lo}"
        if student_year is None:
            year_ok = False
            missing_requirements.append(f"Academic year not set (requires {req_year_label})")
            explanation = f"Please add your academic year in your profile to verify eligibility ({req_year_label})."
        elif not (lo <= student_year <= hi):
            year_ok = False
            missing_requirements.append(f"Academic year must be {req_year_label} (yours is Year {student_year})")
            explanation = f"Open to {req_year_label}; your profile shows Year {student_year}."
        else:
            explanation = f"Your academic year (Year {student_year}) falls within {req_year_label}."
    else:
        explanation = "No academic year restriction specified."
    checks.append({
        "criterion": "Academic Year",
        "required": req_year_label,
        "student_value": f"Year {student_year}" if student_year else "Not specified",
        "passed": year_ok,
        "severity": "hard",
        "explanation": explanation,
    })

    # 5. CGPA check
    min_cgpa = reqs.get("min_cgpa")
    student_cgpa_raw = profile.get("cgpa")
    try:
        student_cgpa = float(student_cgpa_raw) if student_cgpa_raw not in (None, "") else None
    except (ValueError, TypeError):
        student_cgpa = None

    cgpa_ok = True
    if min_cgpa not in (None, "", 0):
        min_cgpa_f = float(min_cgpa)
        if student_cgpa is None:
            cgpa_ok = False
            missing_requirements.append(f"Minimum CGPA {min_cgpa_f:.1f} (please enter your CGPA)")
            explanation = f"Requires at least {min_cgpa_f:.1f} CGPA. Add your CGPA in Student Profile to confirm."
        elif student_cgpa < min_cgpa_f:
            cgpa_ok = False
            missing_requirements.append(f"Minimum CGPA {min_cgpa_f:.1f} (yours is {student_cgpa:.2f})")
            explanation = f"Your CGPA ({student_cgpa:.2f}) is below the minimum requirement ({min_cgpa_f:.1f})."
        else:
            explanation = f"Your CGPA ({student_cgpa:.2f}) meets the minimum ({min_cgpa_f:.1f})."
        req_cgpa_label = f"≥ {min_cgpa_f:.1f} / 10"
    else:
        req_cgpa_label = "No minimum CGPA"
        explanation = "No minimum CGPA cutoff is specified."
    checks.append({
        "criterion": "Minimum CGPA",
        "required": req_cgpa_label,
        "student_value": f"{student_cgpa:.2f}" if student_cgpa is not None else "Not specified",
        "passed": cgpa_ok,
        "severity": "hard",
        "explanation": explanation,
    })

    # 6. Required Skills check
    req_skills = _norm_list(opportunity.get("required_skills"))
    pref_skills = _norm_list(opportunity.get("preferred_skills"))
    student_skills = _norm_list(profile.get("skills"))
    student_skills_norm = {_norm(s) for s in student_skills}

    matched_req_skills = []
    missing_req_skills = []
    for sk in req_skills:
        skn = _norm(sk)
        if skn in student_skills_norm or any(skn in st or st in skn for st in student_skills_norm):
            matched_req_skills.append(sk)
        else:
            missing_req_skills.append(sk)

    matched_pref_skills = []
    missing_pref_skills = []
    for sk in pref_skills:
        skn = _norm(sk)
        if skn in student_skills_norm or any(skn in st or st in skn for st in student_skills_norm):
            matched_pref_skills.append(sk)
        else:
            missing_pref_skills.append(sk)

    skill_coverage = (len(matched_req_skills) / len(req_skills)) if req_skills else 1.0
    skills_ok = skill_coverage >= 0.6 or len(missing_req_skills) == 0
    if missing_req_skills:
        if not skills_ok:
            missing_requirements.append(f"Core required skills missing: {', '.join(missing_req_skills)}")
        explanation = (
            f"Matched {len(matched_req_skills)}/{len(req_skills)} required skills. "
            f"Missing: {', '.join(missing_req_skills)}."
        )
    else:
        explanation = f"All {len(req_skills)} required skills are present in your profile." if req_skills else "No specific mandatory skills listed."
    checks.append({
        "criterion": "Required Skills",
        "required": ", ".join(req_skills) if req_skills else "Open",
        "student_value": f"{len(matched_req_skills)}/{len(req_skills)} matched" if req_skills else "All open",
        "passed": skills_ok,
        "severity": "medium",
        "explanation": explanation,
    })

    # 7. Location preference check (informational / soft check)
    opp_loc = (opportunity.get("location") or "").strip()
    mode = _norm(opportunity.get("mode") or "")
    student_loc = (profile.get("location") or "").strip()
    is_remote = mode in ("remote", "online", "virtual", "hybrid") or "remote" in _norm(opp_loc) or "online" in _norm(opp_loc) or "pan india" in _norm(opp_loc)
    loc_ok = is_remote or not student_loc or _norm(student_loc) in _norm(opp_loc) or _norm(opp_loc) in _norm(student_loc)
    checks.append({
        "criterion": "Location / Mode",
        "required": f"{opp_loc} ({opportunity.get('mode', 'Flexible')})" if opp_loc else opportunity.get("mode", "Flexible"),
        "student_value": student_loc or "Not specified",
        "passed": loc_ok,
        "severity": "soft",
        "explanation": (
            "Remote/online/pan-India opportunity — accessible from your location."
            if is_remote
            else (
                f"Location matches your preference ({student_loc})."
                if loc_ok
                else f"In-person role in {opp_loc}; your profile location is {student_loc}."
            )
        ),
    })

    # Final verdict — strictly Eligible | Not Eligible | Profile Information Missing
    missing_profile_fields = []
    if not _norm(student_degree) and allowed_degrees and "any" not in [_norm(a) for a in allowed_degrees]:
        missing_profile_fields.append("Degree")
    if not _norm(student_branch) and allowed_branches and "any" not in [_norm(a) for a in allowed_branches]:
        missing_profile_fields.append("Branch / Discipline")
    if student_year is None and (min_year is not None or max_year is not None):
        missing_profile_fields.append("Academic Year")
    if student_cgpa is None and min_cgpa not in (None, "", 0):
        missing_profile_fields.append("CGPA")

    hard_failed = [c for c in checks if c["severity"] == "hard" and not c["passed"]]
    medium_failed = [c for c in checks if c["severity"] == "medium" and not c["passed"]]
    passed_count = sum(1 for c in checks if c["passed"])
    score_pct = round((passed_count / len(checks)) * 100)

    # Separate real hard mismatches from simply missing profile fields
    missing_criteria_names = {
        "Minimum CGPA" if f == "CGPA" else f for f in missing_profile_fields
    }
    non_missing_hard_failed = [
        c for c in hard_failed
        if c["criterion"] not in missing_criteria_names
    ]

    if non_missing_hard_failed:
        eligible = False
        status = "Not Eligible"
    elif missing_profile_fields:
        eligible = False
        status = "Profile Information Missing"
    elif medium_failed:
        eligible = False
        status = "Not Eligible"
    else:
        eligible = True
        status = "Eligible"

    # Build human-friendly next action guidance
    if eligible:
        summary = "You meet the eligibility criteria for this opportunity. You can proceed to apply and track your deadline."
    elif status == "Profile Information Missing":
        summary = f"Please complete your profile ({', '.join(missing_profile_fields)}) so we can verify your eligibility accurately."
    elif any(c["criterion"] == "Application Deadline" and not c["passed"] for c in checks):
        summary = "This opportunity's deadline has passed. Explore similar active opportunities instead."
    elif non_missing_hard_failed:
        summary = f"You are currently not eligible because {len(non_missing_hard_failed)} core academic requirement(s) did not match."
    else:
        summary = f"Your academics match, but you are missing required skill(s): {', '.join(missing_req_skills)}. Upskill or explore closer matches."

    return {
        "opportunity_id": opportunity.get("id"),
        "eligible": eligible,
        "status": status,
        "score_percent": score_pct,
        "summary": summary,
        "checks": checks,
        "missing_profile_fields": missing_profile_fields,
        "missing_requirements": missing_requirements,
        "matched_skills": matched_req_skills,
        "missing_skills": missing_req_skills,
        "matched_preferred_skills": matched_pref_skills,
        "missing_preferred_skills": missing_pref_skills,
    }
