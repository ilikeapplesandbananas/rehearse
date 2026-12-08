from __future__ import annotations

# Synthetic candidate test fixtures used strictly for ATS parser regression tests.
# All names, projects, universities, and contact details are fictional.

CV_PRESETS: dict[str, dict[str, str]] = {
    "stripe_data_analyst": {
        "id": "stripe_data_analyst",
        "label": "Stripe Data Analyst Intern Fixture",
        "filename": "Alex_Mokoena_Stripe_Data_Analyst_Intern_CV.pdf",
        "default_company": "Stripe",
        "default_role": "Data Analyst Intern",
        "default_jd": (
            "Own high-impact payments, risk/fraud, and financial analytics deliverables end-to-end. "
            "Build scalable SQL and Python data pipelines, design metrics semantic layers and executive "
            "dashboards, analyze conversion and return friction, and partner with product and engineering teams."
        ),
        "raw_text": """ALEX MOKOENA
000 000 0000 | candidate@example.com | LinkedIn | GitHub | Johannesburg, South Africa

PROFESSIONAL SUMMARY
Analytical BSc Computer Science & Applied Statistics student (82.4% average across 19 passed modules, 14 distinctions | Expected Graduation: December 2027). Experienced in SQL, Python, building scalable data pipelines, designing metrics semantic layers and executive dashboards (Power BI, React/Recharts), and analyzing payments conversion metrics. Ready to own high-impact analytics deliverables end to end as a Data Analyst, Intern at Stripe.

EDUCATION
Bachelor of Science in Computer Science & Information Systems
Northgate University, South Africa | 2024 - Expected Graduation: December 2027
• Cumulative Standing: 82.4% Average across 19 Passed Modules | 14 Distinctions | Top 3 Cohort Achiever
• Relevant Coursework: Database Systems (93%), Programming in Python (91%), Computer Networks & Security

TECHNICAL SKILLS
• SQL & Data Modeling: SQL, PostgreSQL, MySQL, SQLite, Star Schema, Normalization, Parameterized Queries
• Metrics Semantic Layers & BI: Power BI (Power Query, DAX), React, Recharts, Excel
• Data Pipelines & Python: Python, FastAPI, Flask, NumPy, Pytest, Pandas
• Payments & Engineering Stack: REST APIs, Docker, Git, Linux, AWS

ANALYTICS & PAYMENTS PROJECTS
Enterprise Metrics Semantic Layer | Power BI, Power Query, DAX
• Cleaned and validated five operational datasets in Power Query and built a Star Schema metrics semantic layer for net revenue, margins, and regional return friction.

StreamRisk: Real-Time Fraud Scoring Pipeline | Python, PyTorch, ONNX, WebSockets
• Designed a low-latency streaming pipeline computing calibrated fraud and anomaly risk scores across sliding time windows.

LedgerCheckout: Payment Integration Service | Python, Flask, REST APIs, SQL
• Built a fault-tolerant checkout application focusing on transaction idempotency, API error handling, and SQL integrity checks.

WORK EXPERIENCE
Analytics & Software Intern | FinPulse Labs | 2025 - 2026
• Partnered with stakeholders to define KPIs and shipped a TypeScript and React metrics dashboard under a 2-week sprint deadline.""",
    },
    "amazon_sde_sa": {
        "id": "amazon_sde_sa",
        "label": "Amazon SA SDE Intern Fixture",
        "filename": "Priya_Naidoo_Amazon_SA_SDE_CV.pdf",
        "default_company": "Amazon",
        "default_role": "Software Development Engineer Intern",
        "default_jd": (
            "Design and build scalable, cloud-native distributed systems on AWS. Demonstrate strong CS "
            "fundamentals (data structures, algorithms, OOP), full software development lifecycle ownership, "
            "clean maintainable code, CI/CD, and Amazon Leadership Principles."
        ),
        "raw_text": """PRIYA NAIDOO
000 000 0000 | priya@example.com | Midrand, Gauteng | South African Citizen

PROFESSIONAL SUMMARY
Customer-obsessed and analytical Software Engineering student (82% academic average) passionate about cloud-native distributed systems, data structures, algorithms, and OOP. Eager to solve complex customer problems and drive operational excellence as a Software Development Engineer Intern / SDE at Amazon.

EDUCATION
BSc Information Technology (Software Engineering) | Coastal Institute of Technology | 2024 - 2027

COMPETENCIES & TECHNICAL SKILLS
• Programming Languages: Python, Java (OOP), TypeScript, JavaScript, SQL
• Architecture & Cloud: Data Structures, Algorithms, REST APIs, Microservices, AWS, Docker, Kubernetes, CI/CD, Git

WORK EXPERIENCE
Software Engineering Intern | CloudBridge Solutions | Mar 2026 - Apr 2026
• Designed and developed Java application modules using object-oriented patterns and automated unit tests.
IT Systems & Operations Intern | Apex Infra | Jul 2024 - Jan 2025
• Engineered Python identity lifecycle scripts and REST APIs for automated provisioning, saving 40+ hours monthly.
Youth Tech Intern | Civic Tech Hub | Mar 2025 - Aug 2025
• Built Python automation scripts to eliminate manual data entry bottlenecks.

PROJECT EXPERIENCE
OrderQueue: Event-Driven Fulfilment Service | Python, FastAPI, Redis, PostgreSQL
• Built a fault-tolerant async order queue handling retries, dead-letter tracking, and concurrency safety.

CacheMesh: Distributed LRU Cache Benchmark | Java, OOP
• Implemented an O(1) LRU cache with thread-safe locking and synthetic throughput benchmarks.

Library Management System | Java, OOP
• Built a modular object-oriented inventory and borrowing system with clean data structures.

CERTIFICATIONS
• AWS Cloud Practitioner | SQL Foundations | Foundations of Cybersecurity""",
    },
    "bbd_grad_swe": {
        "id": "bbd_grad_swe",
        "label": "BBD Software Engineering Grad Fixture",
        "filename": "Thabo_Dlamini_BBD_Software_Eng_Grad_CV.pdf",
        "default_company": "BBD",
        "default_role": "Graduate Software Engineer",
        "default_jd": (
            "Join BBD's Software Engineering Graduate Programme building bespoke enterprise software across "
            "financial services, banking, and digital platforms. Requires strong Computer Science fundamentals "
            "in Java or C#, OOP, relational databases (SQL), full-stack web dev, Git, and agile teamwork."
        ),
        "raw_text": """THABO DLAMINI
000 000 0000 | thabo@example.com | Pretoria, Gauteng

PROFESSIONAL SUMMARY
Software Engineering student with a strong focus on full-stack architecture, Java OOP, SQL databases, and secure-by-design systems. Eager to contribute clean engineering and client-delivery focus to the BBD Software Engineering Grad Programme.

EDUCATION
BSc Computer Science | Tshwane Tech University | 2024 - 2026

TECHNICAL SKILLS
• Java (OOP), Python, TypeScript, React, SQL, PostgreSQL, REST APIs, Git, Docker

PROJECTS
ClearPay Portal | Python, Flask, REST APIs, SQL | 2026
• Engineered a full-stack web application processing payment workflows with clean architecture and automated tests.
Library Management System | Java, OOP | 2026
• Developed an interactive Java application implementing SOLID principles and object-oriented design patterns.
TaskFlow Board | TypeScript, React, SQLite | 2026
• Built a kanban sprint tracker with clean client-side state management and REST endpoints.""",
    },
    "boxfusion_grad_swe": {
        "id": "boxfusion_grad_swe",
        "label": "Boxfusion SWE Graduate Fixture",
        "filename": "Nomsa_Khumalo_Boxfusion_SWE_Grad_CV.pdf",
        "default_company": "Boxfusion",
        "default_role": "Software Engineering Graduate",
        "default_jd": (
            "Graduate Software Engineer working on enterprise and public-sector digital platforms using "
            "OOP (C#/.NET/Java), SQL Server / PostgreSQL, React, TypeScript, clean architecture, automated "
            "testing, and strong attention to detail."
        ),
        "raw_text": """NOMSA KHUMALO
000 000 0000 | nomsa@example.com | Midrand, Gauteng

PROFESSIONAL SUMMARY
Final-year BSc Software Engineering student seeking a first formal career opportunity through Boxfusion's Software Engineering Graduate Programme. Equipped with OOP (Java/C#), relational SQL databases, React, TypeScript, and automated testing.

TECHNICAL SKILLS
• C#, .NET, Java (OOP, SOLID), Python, React, TypeScript, SQL, PostgreSQL, Docker, Git

PROJECTS
CitizenService Portal | TypeScript, React, Python, FastAPI, Docker
• Engineered a full-stack public service request tracker containerized with Docker Compose and pytest verification.
ExamVault Leaderboard | Python, SQLite
• Built a desktop quiz platform using the DAO pattern and parameterized SQL queries.""",
    },
    "deloitte_infinityx": {
        "id": "deloitte_infinityx",
        "label": "Deloitte InfinityX Tech Consulting Fixture",
        "filename": "Kabelo_Molefe_Deloitte_InfinityX_CV.pdf",
        "default_company": "Deloitte",
        "default_role": "Technology Consulting Graduate (InfinityX)",
        "default_jd": (
            "Launch a consulting career in Technology & Transformation with Deloitte's InfinityX Graduate "
            "Programme. Partner with enterprise clients on digital transformation, business process mapping, "
            "data analytics, software integration, risk analysis, and executive stakeholder communication."
        ),
        "raw_text": """KABELO MOLEFE
000 000 0000 | kabelo@example.com | Johannesburg, Gauteng

PROFESSIONAL SUMMARY
Analytical final-year BSc Information Systems student passionate about solving enterprise business challenges through technology, process mapping, and data. Ready to join Deloitte's InfinityX Graduate Programme.

SKILLS
• Python, SQL, Excel, React, Django, REST APIs, Risk Analysis, Stakeholder Communication

PROJECTS
Community Resource Portal | Python, Django, PostgreSQL (2025)
• Led requirements gathering, ER modeling, and process optimization for a multi-tenant resource portal.
SupplySync Prototype | Python, JavaScript, Next.js (2025)
• Built an integration prototype automating inventory notifications across branch warehouses.""",
    },
    "visa_vca_consulting": {
        "id": "visa_vca_consulting",
        "label": "Visa Consulting & Analytics Fixture",
        "filename": "Zanele_Sithole_Visa_VCA_CV.pdf",
        "default_company": "Visa",
        "default_role": "Visa Consulting & Analytics (VCA) Intern",
        "default_jd": (
            "Advise banks, fintechs, and major merchants in Sub-Saharan Africa on payments strategy, "
            "card portfolio profitability, risk diagnostics, and data-driven commercial growth."
        ),
        "raw_text": """ZANELE SITHOLE
000 000 0000 | zanele@example.com | Johannesburg, South Africa

PROFESSIONAL SUMMARY
Quantitative final-year Computer Science & Finance student available for the VCA Internship in Johannesburg. Combines business case solving, financial ratio analysis, Excel, Power BI, SQL, and Python to translate payment portfolio metrics into executive client recommendations.

PROJECTS
Card Portfolio Margin Analysis | Power BI, Excel, DAX, SQL
• Analyzed interchange revenue, customer attrition, and regional merchant return friction across five datasets.
Checkout Funnel Telemetry | Python, Flask, SQL
• Built a payment transaction diagnostics tool tracking authorization drop-off and latency.""",
    },
    "bluespec_ai_intern": {
        "id": "bluespec_ai_intern",
        "label": "Bluespec AI Developer Intern Fixture",
        "filename": "Devon_Botha_Bluespec_AI_CV.pdf",
        "default_company": "Bluespec Holdings",
        "default_role": "AI Developer Intern",
        "default_jd": (
            "Build practical enterprise AI applications, LLM validation/retry pipelines, real-time detection "
            "tools, Python workflow automation, and Power BI reporting across engineering and operations teams."
        ),
        "raw_text": """DEVON BOTHA
000 000 0000 | devon@example.com | Sandton, Gauteng

PROFESSIONAL SUMMARY
Analytical Software Engineering student seeking the AI Developer Intern role at Bluespec Holdings in Sandton. Combines hands-on experience building LLM validation pipelines, real-time ML inference tools, Python workflow automation, and SQL/Power BI reporting.

SKILLS
• Python, FastAPI, PyTorch, ONNX, LLMs, RAG, SQL, Power BI, TypeScript, React

PROJECTS
PromptGuard Validator | Python, TypeScript
• Engineered a post-processing pipeline with regex sanitization and automated retries for structured LLM outputs.
VoiceShield Detector | Python, PyTorch, ONNX, WebSockets
• Built a real-time audio classification service with sliding-window feature extraction.""",
    },
    "cape_union_mart_bi": {
        "id": "cape_union_mart_bi",
        "label": "Cape Union Mart BI Intern Fixture",
        "filename": "Amina_Patel_Cape_Union_Mart_BI_CV.pdf",
        "default_company": "Cape Union Mart",
        "default_role": "Business Intelligence (BI) Intern",
        "default_jd": (
            "Support retail, merchandise, and e-commerce analytics using SQL, Oracle Analytics Cloud / Power BI, "
            "dimensional data modeling (Star Schema), daily data quality checks, and Python data cleaning scripts."
        ),
        "raw_text": """AMINA PATEL
000 000 0000 | amina@example.com | Cape Town, Western Cape

PROFESSIONAL SUMMARY
Detail-oriented Information Systems student eager to turn retail, merchandise, and e-commerce data into insights as a BI Intern at Cape Union Mart. Brings strong SQL, Python, Excel, Star Schema data modelling, and Power BI skills.

PROJECTS
Retail Stockout & Margin Dashboard | Power BI, Power Query, DAX, Star Schema
• Built a multi-page Star Schema report tracking Gross Profit Margin, stockouts, and store return ratios.
Ecommerce Order Auditor | Python, SQL, Pytest
• Automated nightly order reconciliation checks flagging SKU mismatches and pricing anomalies.""",
    },
    "amazon_dco_tech": {
        "id": "amazon_dco_tech",
        "label": "Amazon DCO Tech Intern Fixture",
        "filename": "Liam_Van_Der_Merwe_Amazon_DCO_CV.pdf",
        "default_company": "Amazon",
        "default_role": "Data Center Operations (DCO) Tech Intern",
        "default_jd": (
            "Maintain mission-critical server and network infrastructure inside AWS Data Centers in Cape Town. "
            "Diagnose server hardware faults, troubleshoot Linux OS and TCP/IP/DNS/DHCP links, and resolve tickets within SLAs."
        ),
        "raw_text": """LIAM VAN DER MERWE
000 000 0000 | liam@example.com | Cape Town, Western Cape

PROFESSIONAL SUMMARY
Hands-on IT & Networking student with practical experience in hardware diagnostics, Linux CLI environments, TCP/IP subnetting, and SLA ticket resolution. Eager to maintain mission-critical server infrastructure as a Data Center Operations (DCO) Tech Intern at Amazon.

SKILLS
• Linux, TCP/IP, DNS, DHCP, Python, Bash, Docker, AWS, Hardware Diagnostics

PROJECTS
NodeHealth Monitor | Python, Linux, CLI
• Built a CLI diagnostic daemon tracking CPU temperature, disk SMART health, and NIC packet drops.
LabNet Automation | Docker, Bash, Python
• Automated local switch VLAN checks and server provisioning runbooks.""",
    },
}
