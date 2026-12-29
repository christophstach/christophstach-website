# public-profile Specification

## Purpose

Let recruiters and hiring engineers see quickly what Christoph Stach works on, take the CV with them and get in touch.

## Requirements

### Requirement: Current work in the introduction

The home page's introduction SHALL name the owner's current employer and what they are responsible for there.

#### Scenario: First read

- **WHEN** a visitor opens the home page
- **THEN** the introduction names the employer, the platform they own and what it serves, without scrolling to a later section

#### Scenario: Without scripts

- **WHEN** the home page is read from the initial HTML
- **THEN** the introduction is complete

### Requirement: Results in plain words

The home page SHALL show measured results of the owner's work, each with its figure and, in ordinary words, what it measures.

#### Scenario: Scanning

- **WHEN** a visitor scans the results
- **THEN** they find the memory saved, the deployment time with the time it took before, and the build time saved

#### Scenario: Screen reader

- **WHEN** a screen reader reads a result
- **THEN** the figure and its explanation are read together and make sense without the rest of the page

### Requirement: Results agree with the CV

A result on the home page MUST NOT claim more than the curriculum does.

#### Scenario: Approximate figure

- **WHEN** the curriculum gives a figure as approximate, such as "~50%"
- **THEN** the home page marks it as approximate too

### Requirement: One name for the CV download

Every link that downloads the CV from a public page SHALL have the same name, which says that it is a PDF.

#### Scenario: Home page and curriculum

- **WHEN** a visitor compares the CV download in the hero, the contact section and the curriculum
- **THEN** all of them are named "Download CV (PDF)" and download the same file

### Requirement: Email leads the contact section

The contact section SHALL offer email before every other way to continue, and MUST show the address only after the visitor asks for it.

#### Scenario: Order

- **WHEN** a visitor reaches the contact section by keyboard
- **THEN** the email actions receive focus before the links to the curriculum, the CV, LinkedIn and GitHub

#### Scenario: Address stays hidden

- **WHEN** the home page is read from the initial HTML
- **THEN** the email address is not in it

#### Scenario: Reveal

- **WHEN** the visitor activates "Reveal email"
- **THEN** the address appears as a mail link

### Requirement: Actions fit a phone

The actions in the hero and the contact section SHALL be at least 44 by 44 CSS pixels on touch devices, and the public pages MUST NOT scroll sideways at a width of 320 CSS pixels.

#### Scenario: Touch

- **WHEN** the home page is opened on a touch device
- **THEN** every action in the hero and the contact section is at least 44 by 44 CSS pixels

#### Scenario: Narrow phone

- **WHEN** the home page or the curriculum is opened 320 CSS pixels wide
- **THEN** the page has no horizontal scrolling

### Requirement: Career at a glance

The home page's introduction SHALL show every job and degree of the website CV on one time axis, each with its title, its employer or school and its dates, and MUST mark the current job.

#### Scenario: Scanning

- **WHEN** a visitor opens the home page on a desktop
- **THEN** they see without scrolling how long each job and degree lasted, which overlapped and which job is current

#### Scenario: Screen reader

- **WHEN** a screen reader reads the career
- **THEN** each entry is a list item with its title, employer or school, start and end

#### Scenario: Website CV changes

- **WHEN** the owner saves the website CV or gives its role to another CV
- **THEN** the cached home page is renewed along with the curriculum
