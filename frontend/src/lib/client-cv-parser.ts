import rawIntelDb from "@/data/company_intelligence.json";
import { MAX_CV_BYTES, MAX_CV_CHARS, MAX_PDF_PAGES } from "@/lib/security";
import type { CandidateProfile, ProjectHighlight } from "@/types/rehearse";

const KNOWN_TECH_SKILLS = [
  "Python", "SQL", "TypeScript", "JavaScript", "Java", "C++", "C#", ".NET", "Go", "Rust", "PHP", "Ruby", "Swift", "Kotlin",
  "React", "Next.js", "Vue", "Angular", "Node.js", "FastAPI", "Flask", "Django", "Spring Boot", "ASP.NET",
  "PostgreSQL", "MySQL", "SQLite", "SQL Server", "MongoDB", "Redis", "Qdrant", "DynamoDB", "Snowflake", "BigQuery",
  "Power BI", "DAX", "Power Query", "Star Schema", "Tableau", "Excel", "ProjectLibre", "Shesha", "Jira", "Scrum",
  "PyTorch", "ONNX", "Scikit-learn", "TensorFlow", "LLMs", "RAG", "LangChain", "OpenCV", "Pandas",
  "AWS", "GCP", "Azure", "Docker", "Kubernetes", "OpenShift", "Linux", "Terraform", "CI/CD", "PLC", "SCADA",
  "REST APIs", "GraphQL", "gRPC", "Kafka", "RabbitMQ", "Spark", "dbt", "NumPy", "Pytest", "Selenium", "Playwright",
  "WebSockets", "Tailwind CSS", "Git", "TCP/IP", "DNS", "DHCP", "POPIA", "CSPRNG", "OWASP", "SIEM", "Burp Suite", "Wireshark", "Nmap",
];

const OVERRIDES = (
  rawIntelDb as unknown as {
    company_overrides: Record<string, { display_name: string }>;
  }
).company_overrides;

export function cleanDashes(text: string): string {
  return text
    .replace(/\u2014/g, ", ")
    .replace(/\u2013/g, "-")
    .replace(/\ufffd/g, "-")
    .replace(/\s+,\s+/g, ", ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

export interface BrowserFileExtraction {
  rawText: string;
  fileType: string;
  pageCount: number;
  imageBase64?: string;
  imageMimeType?: string;
}

const ALLOWED_EXTENSIONS = [".pdf", ".docx", ".txt", ".md", ".png", ".jpg", ".jpeg", ".webp"];

function startsWithBytes(bytes: Uint8Array, prefix: number[]): boolean {
  if (bytes.length < prefix.length) return false;
  return prefix.every((b, idx) => bytes[idx] === b);
}

function containsPdfMagic(bytes: Uint8Array): boolean {
  const limit = Math.min(bytes.length, 1024);
  for (let i = 0; i <= limit - 5; i++) {
    if (
      bytes[i] === 0x25 &&
      bytes[i + 1] === 0x50 &&
      bytes[i + 2] === 0x44 &&
      bytes[i + 3] === 0x46 &&
      bytes[i + 4] === 0x2d
    ) {
      return true;
    }
  }
  return false;
}

export async function extractTextFromBrowserFile(
  file: File
): Promise<BrowserFileExtraction> {
  if (file.size === 0) {
    throw new Error("The selected CV file is empty.");
  }
  if (file.size > MAX_CV_BYTES) {
    throw new Error("CV file exceeds the 10 MB upload limit.");
  }

  const lowerName = file.name.toLowerCase();
  const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
  if (!hasAllowedExt) {
    throw new Error("Unsupported file format. Upload a PDF, DOCX, TXT, MD, or PNG/JPG/WEBP CV.");
  }

  if (lowerName.endsWith(".pdf") || file.type === "application/pdf") {
    const buf = await file.arrayBuffer();
    const headerBytes = new Uint8Array(buf);
    if (!containsPdfMagic(headerBytes)) {
      throw new Error("Invalid PDF file signature. Please upload a valid PDF document.");
    }

    const pdfjs = await import("pdfjs-dist");
    const prefix =
      typeof window !== "undefined" &&
      window.location.pathname.startsWith("/rehearse")
        ? "/rehearse"
        : "";
    pdfjs.GlobalWorkerOptions.workerSrc = `${prefix}/pdf.worker.min.mjs`;

    const loadingTask = pdfjs.getDocument({ data: headerBytes });
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];
    const pageLimit = Math.min(pdf.numPages, MAX_PDF_PAGES);

    for (let pageNum = 1; pageNum <= pageLimit; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      let currentLine = "";
      let lastY: number | null = null;
      const lines: string[] = [];

      for (const item of content.items as {
        str?: string;
        hasEOL?: boolean;
        transform?: number[];
      }[]) {
        const text = item.str || "";
        const y = Array.isArray(item.transform) ? item.transform[5] : null;
        if (lastY !== null && y !== null && Math.abs(y - lastY) > 4) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = text;
        } else {
          currentLine += (currentLine && text && !currentLine.endsWith(" ") && !text.startsWith(" ") ? " " : "") + text;
        }
        if (item.hasEOL) {
          if (currentLine.trim()) lines.push(currentLine.trim());
          currentLine = "";
          lastY = null;
        } else if (y !== null) {
          lastY = y;
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      pageTexts.push(lines.join("\n"));
    }

    return {
      rawText: cleanDashes(pageTexts.join("\n\n")).slice(0, MAX_CV_CHARS),
      fileType: "PDF",
      pageCount: Math.max(1, pdf.numPages),
    };
  }

  if (
    lowerName.endsWith(".docx") ||
    file.type ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    if (!startsWithBytes(bytes, [0x50, 0x4b, 0x03, 0x04])) {
      throw new Error("Invalid DOCX file signature. Please upload a valid .docx file.");
    }
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ arrayBuffer: buf });
    const rawText = cleanDashes(result.value || "").slice(0, MAX_CV_CHARS);
    const pageCount = Math.max(1, Math.floor(rawText.length / 2600) + 1);
    return { rawText, fileType: "DOCX", pageCount };
  }

  if (lowerName.match(/\.(png|jpg|jpeg|webp)$/) || file.type.startsWith("image/")) {
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const isPng = startsWithBytes(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const isJpeg = startsWithBytes(bytes, [0xff, 0xd8, 0xff]);
    const isWebp =
      bytes.length >= 12 &&
      startsWithBytes(bytes, [0x52, 0x49, 0x46, 0x46]) &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    if (!isPng && !isJpeg && !isWebp) {
      throw new Error("Invalid image signature. Upload a PNG, JPEG, or WEBP CV image.");
    }
    let binary = "";
    for (let i = 0; i < bytes.length; i += 8192) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
    }
    return {
      rawText: "[Image CV ready for Vision extraction]",
      fileType: "IMG",
      pageCount: 1,
      imageBase64: btoa(binary),
      imageMimeType: isPng ? "image/png" : isWebp ? "image/webp" : "image/jpeg",
    };
  }

  const buf = await file.arrayBuffer();
  const bytes = new Uint8Array(buf);
  if (bytes.includes(0)) {
    throw new Error("Binary content is not allowed inside text CV uploads.");
  }
  const txt = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
  const rawText = cleanDashes(txt).slice(0, MAX_CV_CHARS);
  const ext = (file.name.split(".").pop() || "TXT").toUpperCase().slice(0, 4);
  return {
    rawText,
    fileType: ext === "MD" ? "MD" : "TXT",
    pageCount: Math.max(1, Math.floor(rawText.length / 2600) + 1),
  };
}

const SECTION_PATTERNS: [string, RegExp][] = [
  ["SUMMARY", /^(?:PROFESSIONAL SUMMARY|PROFILE SUMMARY|EXECUTIVE SUMMARY|CAREER OBJECTIVE|CAREER SUMMARY|PERSONAL STATEMENT|SUMMARY|OBJECTIVE|PROFILE|ABOUT ME)$/i],
  ["PROJECTS", /^(?:[A-Z0-9,&/\- ]*\bPROJECTS?(?:\s+EXPERIENCE|\s*&\s*PORTFOLIO)?|PROJECT\s+EXPERIENCE)$/i],
  ["EDUCATION", /^(?:EDUCATION(?:\s*&\s*(?:ACCREDITED?\s*TRAINING|ACCREDITATION|QUALIFICATIONS|CERTIFICATIONS))?|ACADEMIC\s+(?:BACKGROUND|QUALIFICATIONS|RECORD)|QUALIFICATIONS)$/i],
  ["SKILLS", /^(?:[A-Z0-9,&/\- ]*\b(?:SKILLS|COMPETENCIES)|TECHNICAL\s+STACK)$/i],
  ["EXPERIENCE", /^(?:[A-Z0-9,&/\- ]*\bEXPERIENCE|EMPLOYMENT(?:\s+HISTORY)?|CAREER\s+HISTORY|WORK\s+HISTORY|INTERNSHIPS)$/i],
  ["CERTIFICATIONS", /^(?:CERTIFICATIONS(?:\s*&\s*TRAINING)?|CERTIFICATES|LICENSES\s*&\s*CERTIFICATIONS|COURSES\s*&\s*CERTIFICATIONS|AWARDS\s*&\s*CERTIFICATIONS)$/i],
];

function segmentSections(rawText: string): Record<string, string[]> {
  const sections: Record<string, string[]> = {
    HEADER: [],
    SUMMARY: [],
    EDUCATION: [],
    SKILLS: [],
    EXPERIENCE: [],
    PROJECTS: [],
    CERTIFICATIONS: [],
  };

  let current = "HEADER";
  for (const rawLine of rawText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;
    let matched: string | null = null;
    if (line.length <= 72 && !line.includes("|") && !/^[•\-*]/.test(line)) {
      const alpha = line.replace(/[^a-zA-Z]/g, "");
      const upperCount = alpha.replace(/[^A-Z]/g, "").length;
      const mostlyUpper = alpha.length > 0 && upperCount >= alpha.length * 0.85;
      const conciseTitle = line.split(/\s+/).length <= 5 && !line.endsWith(".") && /^[A-Z]/.test(line);
      if (mostlyUpper || conciseTitle) {
        for (const [sec, pat] of SECTION_PATTERNS) {
          if (pat.test(line)) {
            matched = sec;
            break;
          }
        }
      }
    }
    if (matched) {
      current = matched;
      continue;
    }
    sections[current].push(line);
  }
  return sections;
}

function extractTechsFromText(text: string, knownSkills: string[]): string[] {
  const found: string[] = [];
  const lower = text.toLowerCase();
  for (const sk of KNOWN_TECH_SKILLS) {
    if (lower.includes(sk.toLowerCase()) && !found.includes(sk)) {
      found.push(sk);
    }
    if (found.length >= 5) break;
  }
  return found.length ? found : knownSkills.slice(0, 4);
}

function parseProjects(projLines: string[], skills: string[]): ProjectHighlight[] {
  const projects: ProjectHighlight[] = [];
  let current: { name: string; techs: string[]; bullets: string[] } | null = null;

  const flush = () => {
    if (!current) return;
    const name = cleanDashes(current.name).replace(/^[ .,:;\-|]+|[ .,:;\-|]+$/g, "");
    const summary = cleanDashes(current.bullets.join(" ")).trim();
    if (name.length >= 4) {
      projects.push({
        name,
        summary: (summary || name).slice(0, 260),
        technologies: (current.techs.length ? current.techs : extractTechsFromText(`${name} ${summary}`, skills)).slice(0, 5),
        scale_or_impact: "",
      });
    }
    current = null;
  };

  for (const line of projLines) {
    if (/^(?:\(full|references)/i.test(line)) continue;
    const isBullet = /^[•\-*]/.test(line);
    const cleanBullet = line.replace(/^[•\-*\s]+/, "").trim();

    if (isBullet && cleanBullet.slice(0, 85).includes(":")) {
      const idx = cleanBullet.indexOf(":");
      const head = cleanBullet.slice(0, idx);
      const rest = cleanBullet.slice(idx + 1).trim();
      const capWords = head.split(/\s+/).filter((w) => /^[A-Z]/.test(w)).length;
      if (head.length <= 85 && (head.includes("(") || head.includes("|") || capWords >= 2)) {
        flush();
        current = {
          name: head.replace(/\s*\([^)]+\)\s*$/, "").trim(),
          techs: extractTechsFromText(head, skills),
          bullets: rest ? [rest] : [],
        };
        continue;
      }
    }

    if (isBullet) {
      if (current) current.bullets.push(cleanBullet);
      continue;
    }

    const capHeadWords = line.split(/\s+/).slice(0, 4).filter((w) => /^[A-Z]/.test(w)).length;
    if (line.includes("|") || /\((?:19|20)\d{2}\)\s*$/.test(line) || (line.length <= 95 && capHeadWords >= 2)) {
      flush();
      const titlePart = line.includes("|") ? line.split("|")[0].trim() : line;
      current = {
        name: titlePart.replace(/\s*\((?:19|20)\d{2}\)\s*$/, "").trim(),
        techs: extractTechsFromText(line, skills),
        bullets: [],
      };
    } else if (current) {
      current.bullets.push(line);
    }
  }
  flush();
  return projects.slice(0, 6);
}

export function detectSeniorityFromContext(
  role: string,
  expLevel: string,
  rawText: string
): string {
  const low = `${role} ${expLevel} ${rawText.slice(0, 1200)}`.toLowerCase();
  if (/(vac work|vacation work|holiday work|winter school|summer school|vac programme)/.test(low)) {
    return "vac_work";
  }
  if (/(senior|staff|principal|lead|architect)/.test(role.toLowerCase())) {
    return "mid_senior";
  }
  if (/(intern|internship|graduate|grad programme|bursary|final-year|student|learnership|expected graduation)/.test(low)) {
    return "intern_grad";
  }
  if (/(senior|staff|principal|mid-level)/.test(expLevel.toLowerCase())) {
    return "mid_senior";
  }
  return "junior";
}

export function parseUniversalCvText(rawText: string): CandidateProfile {
  const normalized = cleanDashes(rawText);
  const lower = normalized.toLowerCase();
  const sections = segmentSections(normalized);

  // 1. Candidate name
  const headerLines = sections.HEADER.length
    ? sections.HEADER
    : normalized.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 5);

  let candidate_name = "Candidate";
  for (const hline of headerLines.slice(0, 3)) {
    const words = hline.split(/\s+/);
    if (words.length >= 2 && words.length <= 4 && hline.length <= 45 && !/[@:/|0-9]/.test(hline)) {
      candidate_name =
        hline === hline.toUpperCase()
          ? hline.replace(/\w\S*/g, (w) => w[0].toUpperCase() + w.slice(1).toLowerCase())
          : hline;
      break;
    }
  }

  // 2. Location
  const headerBlob = headerLines.join(" ");
  let location = "";
  const locMatch = headerBlob.match(
    /\b(Midrand,\s*Gauteng|Pretoria,\s*Gauteng|Centurion,\s*Gauteng|Sandton,\s*Gauteng|Cape Town,\s*Western Cape|Stellenbosch,\s*Western Cape|Durban,\s*KwaZulu-?Natal|Johannesburg,\s*South Africa|Johannesburg Metropolitan Area|San Francisco,\s*CA|New York,\s*NY|Austin,\s*TX|Seattle,\s*WA|London,\s*UK|Berlin,\s*Germany|[A-Z][a-z]{2,18},\s*[A-Z][A-Za-z ]{1,20})\b/
  );
  if (locMatch) location = locMatch[1].trim();

  // 3. Level & badge
  const avgMatch = lower.match(/(\d{2}(?:\.\d)?%)\s*(?:academic\s+)?average/);
  const distMatch = lower.match(/(\d+)\s+distinctions?/);
  const yearsMatch = lower.match(/(\d+)\+?\s*(?:years?|yrs?)\s+(?:of\s+)?experience/);
  const isStudentOrGrad = /(bsc|bcom|beng|bachelor|student|expected graduation|graduate|intern|learnership|vac work|vacation work)/.test(lower);

  let years_experience = "Hands-on experience & projects";
  if (avgMatch && distMatch) years_experience = `${avgMatch[1]} avg · ${distMatch[1]} distinctions`;
  else if (avgMatch) years_experience = `${avgMatch[1]} academic avg`;
  else if (lower.includes("top 3 achiever")) years_experience = "Top 3 Achiever";
  else if (yearsMatch) years_experience = Number(yearsMatch[1]) === 1 ? "1 year experience" : `${yearsMatch[1]} years experience`;

  let experience_level = "Tech Builder";
  if (/\b(staff|principal)\b/.test(lower)) experience_level = "Staff / Principal engineer";
  else if (/\bsenior\b/.test(lower) && !isStudentOrGrad) experience_level = "Senior engineer";
  else if (lower.includes("vac work") || lower.includes("vacation work")) experience_level = "Tech Student · Vac Work";
  else if (isStudentOrGrad) experience_level = "Student · Grad / Intern";
  else if (yearsMatch && Number(yearsMatch[1]) >= 3) experience_level = "Mid-level engineer";

  // 4. Education
  let education = "";
  for (const el of sections.EDUCATION) {
    if (/(bsc|bcom|beng|bachelor|master|honours|university|college|degree|diploma)/i.test(el)) {
      education = cleanDashes(el.split("|")[0].trim());
      break;
    }
  }

  // 5. Skills
  const skillsBlob = sections.SKILLS.join(" ").toLowerCase() || lower;
  const primary_skills: string[] = [];
  for (const sk of KNOWN_TECH_SKILLS) {
    const esc = sk.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").toLowerCase();
    const pat = new RegExp(`(?<![a-z0-9])${esc}(?![a-z0-9])`);
    if (pat.test(skillsBlob) || pat.test(lower)) {
      if (!primary_skills.includes(sk)) primary_skills.push(sk);
    }
    if (primary_skills.length >= 10) break;
  }

  // 6. Projects, Experience, Certifications
  let projects = parseProjects(sections.PROJECTS, primary_skills);
  if (projects.length === 0) {
    const verbRegex = /(?:Architected|Built|Designed|Engineered|Developed|Led)\s+(?:a|an|the)?\s*([A-Z][A-Za-z0-9\-/& ]{4,42}?)(?=\s+(?:ingesting|processing|handling|in|using|for|with|that|to|across)\b|[.,;\n]|$)/g;
    let m: RegExpExecArray | null;
    while ((m = verbRegex.exec(normalized)) !== null && projects.length < 4) {
      const pName = m[1].trim();
      projects.push({ name: pName, summary: pName, technologies: primary_skills.slice(0, 3), scale_or_impact: "" });
    }
  }

  const work_experience = sections.EXPERIENCE
    .filter((l) => !/^[•\-*]/.test(l) && /(intern|developer|engineer|consultant|analyst|manager|lead|202|201)/i.test(l) && l.length <= 95)
    .slice(0, 5);

  const certifications = sections.CERTIFICATIONS
    .flatMap((l) => l.replace(/^[•\-*\s]+/, "").split("|"))
    .map((x) => cleanDashes(x).trim())
    .filter((x) => x.length >= 5)
    .slice(0, 8);

  // 7. Target company & role detection (strictly from Summary / Objective)
  const summaryScope = (sections.SUMMARY.join(" ") || normalized.slice(0, 900)).toLowerCase();
  const maskedHead = summaryScope.replace(
    /\bmicrosoft\s+(?:excel|word|powerpoint|power\s+bi|office|sql|azure|teams|365)\b|\bgoogle\s+(?:gemini|cloud|analytics|workspace|chrome|colab)\b|\boracle\s+(?:retail|analytics|database|sql|cloud)\b/g,
    " "
  );

  let detected_target_company = "";
  const sortedOverrides = Object.entries(OVERRIDES).sort((a, b) => b[0].length - a[0].length);
  for (const [ovKey, ov] of sortedOverrides) {
    if (ovKey === "aws" && !/\b(?:at|with|join|joining|for|to)\s+aws\b/.test(maskedHead)) continue;
    const esc = ovKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const pre = new RegExp(`\\b(?:at|with|within|through|to|join(?:ing)?|applying\\s+for)\\s+(?:the\\s+)?${esc}(?![a-z0-9])`);
    const post = new RegExp(`(?<![a-z0-9])${esc}(?:'s)?\\s+(?:software|graduate|grad|intern|internship|vac|bursary|retail|payments|programme|role)\\b`);
    if (pre.test(maskedHead) || post.test(maskedHead)) {
      detected_target_company = ov.display_name;
      break;
    }
  }

  let detected_target_role = "";
  const rolePatterns: [RegExp, string][] = [
    [/data\s+analyst\s*,?\s*intern/, "Data Analyst Intern"],
    [/\bbi\s+intern\b|business\s+intelligence\s+intern/, "Business Intelligence (BI) Intern"],
    [/data\s+center\s+operations\s*\(?(?:dco)?\)?\s*tech\s+intern/, "Data Center Operations (DCO) Tech Intern"],
    [/software\s+development\s+engineer\s+intern/, "Software Development Engineer Intern"],
    [/product\s+management\s+intern|product\s+internship/, "Product Management Intern"],
    [/ai\s+developer\s+intern/, "AI Developer Intern"],
    [/vca\s+intern(?:ship)?|visa\s+consulting/, "Visa Consulting & Analytics (VCA) Intern"],
    [/software\s+engineering\s+grad(?:uate)?\s+programme/, "Graduate Software Engineer"],
    [/vac(?:ation)?\s*work|holiday\s+work/, "Vacation Work (Vac Work) Student"],
    [/cyber\s*security\s+analyst|soc\s+analyst|penetration\s+tester|pentester/, "Cybersecurity Analyst / Penetration Tester"],
    [/(?:technical\s+)?project\s+manager|scrum\s+master/, "Technical Project Manager"],
    [/product\s+manager/, "Product Manager"],
    [/business\s+analyst/, "Technical Business Analyst"],
    [/qa\s+(?:automation\s+)?engineer|sdet/, "QA Automation / SDET Engineer"],
  ];
  for (const [pat, label] of rolePatterns) {
    if (pat.test(summaryScope)) {
      detected_target_role = label;
      break;
    }
  }

  const seniority_track = detectSeniorityFromContext(detected_target_role, experience_level, normalized);
  if (!detected_target_role) {
    const skillStr = `${primary_skills.join(" ").toLowerCase()} ${lower.slice(0, 1800)}`;
    if (/(pentest|owasp|siem|soc analyst|burp suite)/.test(skillStr)) detected_target_role = "Cybersecurity Analyst / Penetration Tester";
    else if (/(critical path|wbs|scrum master|projectlibre)/.test(skillStr)) detected_target_role = "Technical Project Manager";
    else if (/(product roadmap|prd|customer value proposition)/.test(skillStr)) detected_target_role = seniority_track === "mid_senior" ? "Product Manager" : "Product Management Intern";
    else if (/(power bi|dax|power query|star schema|tableau)/.test(skillStr)) detected_target_role = seniority_track === "mid_senior" ? "Data Engineer" : "Business Intelligence (BI) Intern";
    else if (/(pytorch|onnx|rag|llm|machine learning)/.test(skillStr)) detected_target_role = seniority_track === "mid_senior" ? "Machine Learning / AI Engineer" : "AI Developer Intern";
    else if (seniority_track === "vac_work") detected_target_role = "Vacation Work (Vac Work) Student";
    else if (seniority_track === "intern_grad") detected_target_role = "Graduate Software Engineer";
    else if (/(react|next\.js)/.test(skillStr) && /(fastapi|django|node|sql)/.test(skillStr)) detected_target_role = "Full-Stack Engineer";
    else detected_target_role = "Backend Engineer";
  }

  const projects_summary_line = projects.length
    ? work_experience.length
      ? `Extracted ${projects.length} projects (including ${projects[0].name}), ${work_experience.length} experience roles, and ${primary_skills.length} skills.`
      : `Found ${projects.length} projects, including ${projects[0].name}.`
    : primary_skills.length
    ? `Extracted experience across ${primary_skills.slice(0, 4).join(", ")}.`
    : "CV parsed and ready for interview setup.";

  return {
    candidate_name,
    experience_level,
    years_experience,
    location,
    primary_skills,
    projects,
    work_experience,
    certifications,
    education,
    extraction_method: "Text extracted",
    projects_summary_line,
    detected_target_company,
    detected_target_role,
    seniority_track,
  };
}
