/**
 * Web's `"use server"` functions, by file and name, and the operation each one asks
 * the API for. The check fails for a function that isn't here, and for an entry
 * whose function is gone.
 */
export const SERVER_FUNCTIONS: Readonly<Record<string, string>> = {
  "src/routes/_site/index.tsx#getHomeData": "publicData.home",
  "src/routes/_site/curriculum.tsx#getCurriculumData": "publicData.websiteCv",
  "src/lib/cv-print.ts#primaryCvQuery": "publicData.primaryCv",

  "src/lib/admin/session.ts#clearSession": "auth.signOut",

  "src/lib/admin/queries.ts#adminUserQuery": "adminReads.user",
  "src/lib/admin/queries.ts#adminCvsQuery": "adminReads.cvs",
  "src/lib/admin/queries.ts#adminApplicationsQuery": "adminReads.applications",
  "src/lib/admin/queries.ts#adminCoverLettersQuery": "adminReads.coverLetters",
  "src/lib/admin/queries.ts#adminContentQuery": "adminReads.content",
  "src/lib/admin/queries.ts#adminProfileQuery": "adminReads.profile",
  "src/lib/admin/queries.ts#adminProjectsQuery": "adminReads.projects",
  "src/lib/admin/queries.ts#adminPostingsQuery": "adminReads.postings",
  "src/lib/admin/queries.ts#adminCollectorsQuery": "adminReads.collectors",
  "src/lib/admin/queries.ts#adminCompaniesQuery": "adminReads.companies",
  "src/lib/admin/queries.ts#adminJobSearchQuery": "adminReads.jobSearch",
  "src/lib/admin/cvs.ts#adminCvPrintQuery": "adminReads.cvPrint",
  "src/lib/admin/letters.ts#adminLetterPrintQuery": "adminReads.letterPrint",
  "src/lib/admin/applications.ts#adminSentCvQuery": "adminReads.sentCv",
  "src/lib/admin/applications.ts#adminSentLetterQuery": "adminReads.sentLetter",

  "src/lib/admin/content.ts#saveAdminEntry": "adminWrites.saveEntry",
  "src/lib/admin/content.ts#deleteAdminEntry": "adminWrites.deleteEntry",
  "src/lib/admin/content.ts#saveAdminSkillGroups": "adminWrites.saveSkillGroups",
  "src/lib/admin/content.ts#saveAdminProfile": "adminWrites.saveProfile",
  "src/lib/admin/content.ts#saveAdminProject": "adminWrites.saveProject",
  "src/lib/admin/content.ts#deleteAdminProject": "adminWrites.deleteProject",

  "src/lib/admin/cvs.ts#saveAdminCv": "adminWrites.saveCv",
  "src/lib/admin/cvs.ts#deleteAdminCv": "adminWrites.deleteCv",
  "src/lib/admin/cvs.ts#markAdminCv": "adminWrites.markCv",
  "src/lib/admin/cvs.ts#checkCvPages": "adminWrites.checkCvPages",

  "src/lib/admin/letters.ts#saveAdminLetter": "adminWrites.saveLetter",
  "src/lib/admin/letters.ts#deleteAdminLetter": "adminWrites.deleteLetter",
  "src/lib/admin/letters.ts#checkAdminLetterPages": "adminWrites.checkLetterPages",

  "src/lib/admin/applications.ts#saveAdminApplication": "adminWrites.saveApplication",
  "src/lib/admin/applications.ts#deleteAdminApplication": "adminWrites.deleteApplication",
  "src/lib/admin/applications.ts#settleAdminNextStep": "adminWrites.settleNextStep",
  "src/lib/admin/applications.ts#markAdminApplicationSent": "adminWrites.markApplicationSent",

  "src/lib/admin/companies.ts#createAdminCompany": "adminWrites.createCompany",
  "src/lib/admin/companies.ts#saveAdminCompany": "adminWrites.saveCompany",
  "src/lib/admin/companies.ts#deleteAdminCompany": "adminWrites.deleteCompany",
  "src/lib/admin/companies.ts#recheckAdminCompany": "adminWrites.checkCompany",

  "src/lib/admin/postings.ts#addAdminPostingByUrl": "adminWrites.addPosting",
  "src/lib/admin/postings.ts#saveAdminPosting": "adminWrites.savePosting",
  "src/lib/admin/postings.ts#setAdminPostingsStatus": "adminWrites.setPostingsStatus",
  "src/lib/admin/postings.ts#deleteAdminPosting": "adminWrites.deletePosting",
  "src/lib/admin/postings.ts#applyToAdminPosting": "adminWrites.applyToPosting",
  "src/lib/admin/postings.ts#scoreAdminPosting": "adminWrites.scorePosting",
  "src/lib/admin/postings.ts#scoreAdminPostings": "adminWrites.scorePostings",
  "src/lib/admin/postings.ts#saveAdminJobSearch": "adminWrites.saveJobSearch",
  "src/lib/admin/postings.ts#createAdminCollector": "adminWrites.createCollector",
  "src/lib/admin/postings.ts#updateAdminCollector": "adminWrites.updateCollector",
  "src/lib/admin/postings.ts#deleteAdminCollector": "adminWrites.deleteCollector",
  "src/lib/admin/postings.ts#runAdminCollector": "adminWrites.runCollector",
  "src/lib/admin/postings.ts#renewAdminCollectorSecret": "adminWrites.renewCollectorSecret",
  "src/lib/admin/postings.ts#rereadAdminCollector": "adminWrites.rereadCollector",
};
