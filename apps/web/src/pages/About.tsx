/**
 * @file About page for the Satset Notetaking application.
 *
 * @route /about
 * @access Public
 * @exports About — Default page component describing the project, its creator, and core values.
 * @see Home.tsx for the public marketing landing page.
 */
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { BackToTop } from "@/components/ui/back-to-top";
import { Helmet } from "react-helmet-async";
import {
  User,
  MapPin,
  Phone,
  Mail,
  Globe,
  Award,
  GraduationCap,
  Briefcase,
  TrendingUp,
  Users,
  BookOpen,
  Star,
  ArrowLeft
} from "lucide-react";
import { Linkedin } from "@/components/icons/brandIcons";
import { Link, useNavigate } from "react-router";

/**
 * About page component.
 *
 * Renders information about the Satset Notetaking project, its mission, creator
 * background, open-source philosophy, and links to related pages.
 *
 * @route /about
 * @returns The About page UI.
 */
const About = () => {
  const navigate = useNavigate();

  const siteUrl = "https://satset.belajarcarabelajar.com";
  const pageUrl = `${siteUrl}/about`;
  const title = "Tentang Iwan Kurniawan - Creator Satset Note-taking";
  const description = "Iwan Kurniawan adalah content creator dan AI digital marketer dengan 500,000+ followers. Passionate dalam mengembangkan aplikasi produktivitas seperti Satset Note-taking yang fokus pada kecepatan dan keamanan.";
  const imageUrl = "https://cdn.belajarcarabelajar.com/iwan-kurniawan-profile.webp";

  const experiences = [
    {
      title: "Content Creator and Digital Marketer",
      company: "@belajarcarabelajar",
      period: "February 2021 - Present",
      achievements: [
        "302K+ followers on Instagram, 130K+ on TikTok, 40K+ on Threads",
        "10M+ monthly views across platforms",
        "Increased sales by over 40% in 2024",
        "600+ paid course memberships",
        "Collaborated with 18+ brands as KOL/influencer"
      ]
    },
    {
      title: "Blog & SEO Writer for Educational Content",
      company: "belajarcarabelajar.com",
      period: "June 2023 - Present",
      achievements: [
        "138K+ search impressions & 9.5K+ organic clicks in 3 months",
        "CTR: 6.9%, Average position: 11.2",
        "15K+ users (14K new) in 3 months",
        "1m 30s average engagement time"
      ]
    },
    {
      title: "Social Media Specialist & AI Automation Intern",
      company: "PT Akademi Pembelajar Produktif",
      period: "January - April 2025",
      achievements: [
        "Cut content production time by 60% (133 min to 53 min)",
        "Increased monthly output by 150% (12 to 30 content)",
        "90-93% savings in content creation costs",
        "Best Intern of the Month (Jan 2025)"
      ]
    }
  ];

  const certifications = [
    "Meta Certified Digital Marketing Associate (Meta Blueprint Program)",
    "Meta Social Media Marketing Professional Certification (Coursera)",
    "Google Digital Marketing & E-commerce Professional Certificate (Coursera)",
    "Google Analytics Professional Certification (Coursera)",
    "Meta Marketing Analytics Professional Certification (Coursera)",
    "Salesforce Sales Operations Professional Certificate (Coursera)",
    "Google Project Management Professional Certificate (Coursera)",
    "Machine Learning Specialization by Stanford University & DeepLearning.AI (Coursera)",
    "Prompt Engineering Specialization by Vanderbilt University (Coursera)",
    "Goodwill® Career Coach and Navigator Specialization (Coursera)",
    "Gemini Certified Educator by Google (valid through September 2028)"
  ];

  const awards = [
    {
      title: "1st Place on Global Leaderboard – Learn Earth: Adaptive Learning",
      description: "Rank #1 out of 10,000+ global users with 66,024 points",
      date: "October 2025"
    },
    {
      title: "Youth Pioneer in Education",
      description: "Third place as pioneering youth in Bandung Regency, West Java",
      date: "June 2021"
    },
    {
      title: "UPG Sustainability Leaders",
      description: "Selected from 4200+ applicants, one of 500+ people worldwide",
      date: "April 2021"
    }
  ];

  return (
    <>
      <Helmet>
        <title>{title}</title>
        <meta name="description" content={description} />
        <link rel="canonical" href={pageUrl} />

        {/* Open Graph */}
        <meta property="og:type" content="profile" />
        <meta property="og:url" content={pageUrl} />
        <meta property="og:title" content={title} />
        <meta property="og:description" content={description} />
        <meta property="og:image" content={imageUrl} />
        <meta property="og:locale" content="id_ID" />

        {/* Twitter */}
        <meta name="twitter:card" content="summary_large_image" />
        <meta name="twitter:url" content={pageUrl} />
        <meta name="twitter:title" content={title} />
        <meta name="twitter:description" content={description} />
        <meta name="twitter:image" content={imageUrl} />
        <meta name="twitter:creator" content="@belajarcarabelajar" />

        {/* Structured Data - Person Schema */}
        <script type="application/ld+json">
          {JSON.stringify({
            "@context": "https://schema.org",
            "@type": "Person",
            "name": "Iwan Kurniawan",
            "alternateName": "Belajar Cara Belajar",
            "jobTitle": "Content Creator & AI Digital Marketer",
            "description": "Passionate content creator and digital marketer with four years of extensive experience in developing educational content for 500,000+ students",
            "url": "https://belajarcarabelajar.com",
            "email": "iwan@belajarcarabelajar.com",
            "telephone": "+62-821-2926-7114",
            "image": imageUrl,
            "address": {
              "@type": "PostalAddress",
              "addressLocality": "Bandung",
              "addressRegion": "Jawa Barat",
              "addressCountry": "Indonesia"
            },
            "sameAs": [
              "https://www.instagram.com/belajarcarabelajar/",
              "https://www.linkedin.com/in/iwan-kurniawan21/",
              "https://belajarcarabelajar.com",
              "https://bit.ly/iwan-portfolio"
            ],
            "worksFor": {
              "@type": "Organization",
              "name": "Belajar Cara Belajar"
            },
            "alumniOf": {
              "@type": "EducationalOrganization",
              "name": "Universitas Indonesia"
            },
            "knowsAbout": [
              "Digital Marketing",
              "AI Automation",
              "Content Creation",
              "Social Media Marketing",
              "SEO",
              "Copywriting",
              "Prompt Engineering"
            ]
          })}
        </script>
      </Helmet>
      <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
        <div className="container mx-auto px-4 py-8 landscape:py-4">
          <div className="max-w-4xl mx-auto">
            {/* Header */}
            <div className="flex items-center gap-4 mb-8 landscape:mb-4">
              <Button
                aria-label="Halaman sebelumnya"
                variant="ghost"
                size="icon"
                onClick={() => navigate('/')}
                className="h-10 w-10"
              >
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h1 className="text-3xl font-bold">About the Creator</h1>
                <p className="text-gray-600 dark:text-gray-400">
                  Meet the mind behind Satset Note-taking
                </p>
              </div>
            </div>

            {/* Profile Header */}
            <Card className="mb-8 landscape:mb-4">
              <CardHeader className="text-center">
                <div className="mx-auto mb-4 h-32 w-32 rounded-full overflow-hidden">
                  <img
                    src={imageUrl}
                    alt="Iwan Kurniawan - Creator of Satset Note-taking"
                    className="h-full w-full object-cover"
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    width={128}
                    height={128}
                  />
                </div>
                <CardTitle className="text-2xl">I W A N  K U R N I A W A N</CardTitle>
                <CardDescription className="text-lg font-medium text-blue-600">
                  CONTENT CREATOR & AI DIGITAL MARKETER
                </CardDescription>

                {/* Contact Info */}
                <div className="flex flex-wrap justify-center gap-4 mt-4 text-sm text-gray-600 dark:text-gray-400">
                  <div className="flex items-center gap-1">
                    <MapPin className="h-4 w-4" />
                    Bandung, Jawa Barat
                  </div>
                  <a href="tel:+6282129267114" className="flex items-center gap-1 hover:text-primary transition-colors">
                    <Phone className="h-4 w-4" />
                    +62 821-2926-7114
                  </a>
                  <a href="mailto:iwan@belajarcarabelajar.com" className="flex items-center gap-1 hover:text-primary transition-colors break-all">
                    <Mail className="h-4 w-4 shrink-0" />
                    <span>iwan@belajarcarabelajar.com</span>
                  </a>
                  <a href="https://belajarcarabelajar.com" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-primary transition-colors">
                    <Globe className="h-4 w-4" />
                    belajarcarabelajar.com
                  </a>
                </div>

                {/* Additional Links */}
                <div className="flex flex-wrap justify-center gap-4 mt-3 text-sm">
                  <a href="https://bit.ly/iwan-portfolio" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline">
                    <Briefcase className="h-4 w-4" />
                    Portfolio
                  </a>
                  <a href="https://www.instagram.com/belajarcarabelajar/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline">
                    <User className="h-4 w-4" />
                    @belajarcarabelajar
                  </a>
                  <a href="https://www.linkedin.com/in/iwan-kurniawan21/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline">
                    <Linkedin className="h-4 w-4" />
                    LinkedIn
                  </a>
                </div>
              </CardHeader>
              <CardContent>
                <p className="text-center text-gray-700 dark:text-gray-300 leading-relaxed">
                  Passionate content creator and digital marketer with four years of extensive experience in developing
                  educational content. Expert in optimizing social media content to enhance learning skills & experiences for
                  approximately <strong>500,000+ students</strong> across Instagram, TikTok, and Threads. Proficient in digital marketing &
                  AI Automation, focusing on social media strategy, advertising, copywriting, and prompt engineering.
                </p>
              </CardContent>
            </Card>

            {/* Professional Experience */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Briefcase className="h-5 w-5" />
                  Professional Experience
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-6">
                {experiences.map((exp, index) => (
                  <div key={index} className="border-b border-gray-200 dark:border-gray-700 last:border-b-0 pb-6 last:pb-0">
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-start mb-2 gap-2 sm:gap-0">
                      <div>
                        <h3 className="font-semibold text-lg">{exp.title}</h3>
                        <p className="text-blue-600 dark:text-blue-400">{exp.company}</p>
                      </div>
                      <Badge variant="outline" className="w-fit">{exp.period}</Badge>
                    </div>
                    <ul className="space-y-1 mt-3">
                      {exp.achievements.map((achievement, i) => (
                        <li key={i} className="flex items-start gap-2 text-sm text-gray-600 dark:text-gray-400">
                          <TrendingUp className="h-4 w-4 mt-0.5 shrink-0 text-green-500" />
                          {achievement}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </CardContent>
            </Card>

            {/* Education */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <GraduationCap className="h-5 w-5" />
                  Education & Scholarship
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div>
                    <h3 className="font-semibold">Universitas Indonesia - GPA: 3.91 (Summa Cumlaude Predicate)</h3>
                    <p className="text-blue-600 dark:text-blue-400">Diploma in Advertising Creative (D-3) "A.Md.I.Kom"</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">August 2022 - 2025 | Depok, Jawa Barat | Expected Graduate: August 2025</p>
                    <p className="text-sm text-gray-600 dark:text-gray-400">August 2022 – 2025 | Depok, Jawa Barat | Expected Graduate: August 2025</p>
                    <p className="text-sm mt-2">Specialization in Copywriting, Content Writing, Digital Marketing, and Advertising.</p>
                  </div>
                  <div className="mt-4">
                    <h4 className="font-medium mb-2">Special Programs:</h4>
                    <ul className="space-y-1 text-sm text-gray-600 dark:text-gray-400">
                      <li>• Machine Learning Cohort in Bangkit Academy – MSIB Kampus Merdeka Program Batch 6 (2024)</li>
                      <li>• Digital Marketing with AI Cohort in B-onecorp – MSIB Kampus Merdeka Program Batch 7 (2024)</li>
                      <li>• Awardee JABAR Future Leader Scholarship (2022 – 2024) – 8 million per year funding</li>
                    </ul>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Awards & Honors */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Award className="h-5 w-5" />
                  Honors & Awards
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {awards.map((award, index) => (
                    <div key={index} className="flex items-start gap-3">
                      <Star className="h-5 w-5 text-yellow-500 mt-0.5 shrink-0" />
                      <div>
                        <h3 className="font-semibold">{award.title}</h3>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{award.description}</p>
                        <Badge variant="secondary" className="mt-1">{award.date}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Certifications */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <BookOpen className="h-5 w-5" />
                  Certifications
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid md:grid-cols-2 gap-3">
                  {certifications.map((cert, index) => (
                    <div key={index} className="flex items-center gap-2 p-2 rounded-lg bg-gray-50 dark:bg-gray-800">
                      <Badge variant="outline" className="shrink-0">✓</Badge>
                      <span className="text-sm">{cert}</span>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Projects & Community */}
            <Card className="mb-8">
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Organization & Projects
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div>
                  <h3 className="font-semibold">BCB Study Community</h3>
                  <p className="text-blue-600 dark:text-blue-400">Founder | January 2022 - Present</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    Leading BCB Community Indonesia with 2,156+ community members and responsible for leading more than 30+ sub-communities across majors in Indonesia
                  </p>
                </div>
                <div>
                  <h3 className="font-semibold">BCB School of Freedom</h3>
                  <p className="text-blue-600 dark:text-blue-400">Founder | August 2025 - Present</p>
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                    Free open-access educational platform with curated quality curriculum materials and collaborative learning system, enabling self-directed learning accessible to anyone and anywhere
                  </p>
                </div>
              </CardContent>
            </Card>

            {/* Call to Action */}
            <Card>
              <CardContent className="text-center py-8">
                <h3 className="text-xl font-semibold mb-4">Experience Satset Note-taking</h3>
                <p className="text-gray-600 dark:text-gray-400 mb-6">
                  Built with the same passion for education and efficiency that drives all my work.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Link to="/">
                    <Button size="lg">
                      Try Satset Note-taking
                    </Button>
                  </Link>
                  <Button variant="outline" size="lg" asChild>
                    <a href="https://belajarcarabelajar.com/" target="_blank" rel="noopener noreferrer">
                      Visit My Website
                    </a>
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
      <BackToTop />
    </>
  );
};

export default About;
