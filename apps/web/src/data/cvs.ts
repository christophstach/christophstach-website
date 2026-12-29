export type { Cv, EntryPick } from "@christophstach/contracts/data/cvs";

/**
 * Shows the download buttons for the primary CV on the home and curriculum
 * pages. Set to false to hide them, for example while the CV is reworked. The
 * PDF route and the admin keep working either way.
 */
const cvDownloadVisible = true;

/** The one name of every link to the CV's PDF. */
const CV_DOWNLOAD_LABEL = "Download CV (PDF)";

export { CV_DOWNLOAD_LABEL, cvDownloadVisible };
