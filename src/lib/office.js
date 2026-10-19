// Single source of truth for the office address.
//
// The portal serves one physical office, so there is no office picker and no
// per-user office column in use -- every employee works at the Region 11
// office. It is still stored on `User.officeLocation` for future multi-site
// use, but the profile displays this constant instead of the (usually unset)
// column so the field never renders blank.
export const OFFICE_NAME = "DTI Regional Office XI";
export const OFFICE_ADDRESS = "Mintrade Bldg., Monteverde-Sales Sts., Davao City";
export const OFFICE_LABEL = "DTI Region 11";