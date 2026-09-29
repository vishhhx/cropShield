import { ImageSourcePropType } from "react-native";

export type Scheme = {
  id: string;
  name: string;
  shortName: string;
  ministry: string;
  summary: string;
  benefit: string;
  eligibility: string;
  steps: string[];
  image: ImageSourcePropType;
  sourceUrl: string;
  sourceLabel: string;
};

export const schemes: Scheme[] = [
  {
    id: "pm-kisan",
    name: "PM-KISAN Samman Nidhi",
    shortName: "PM-KISAN",
    ministry: "Ministry of Agriculture & Farmers Welfare",
    summary:
      "Income support for eligible landholding farmer families across India.",
    benefit:
      "Rs. 6,000 per year in three equal instalments, transferred directly to the beneficiary bank account.",
    eligibility:
      "Eligible landholding farmer families are identified by the State or UT administration. Exclusion rules apply.",
    steps: [
      "Complete farmer registration on the official PM-KISAN portal.",
      "Keep Aadhaar, bank account, and land record details ready.",
      "Finish eKYC and use Know Your Status to track payments.",
    ],
    image: require("../assets/images/schemes/pm-kisan.jpg"),
    sourceUrl: "https://pmkisan.gov.in/",
    sourceLabel: "Open PM-KISAN portal",
  },
  {
    id: "pmfby",
    name: "Pradhan Mantri Fasal Bima Yojana",
    shortName: "PMFBY",
    ministry: "Ministry of Agriculture & Farmers Welfare",
    summary:
      "Crop insurance support against eligible crop losses and natural risks.",
    benefit:
      "Insurance cover and financial support for notified crops and risks under the applicable season and state crop calendar.",
    eligibility:
      "Farmers growing notified crops in notified areas can apply subject to the current season rules and cut-off dates.",
    steps: [
      "Check whether your crop and area are notified for the current season.",
      "Compare the premium and coverage using the official calculator.",
      "Apply through the portal, bank, or authorised channel before the deadline.",
    ],
    image: require("../assets/images/schemes/pmfby.jpg"),
    sourceUrl: "https://pmfby.gov.in/",
    sourceLabel: "Open PMFBY portal",
  },
  {
    id: "soil-health-card",
    name: "Soil Health Card",
    shortName: "SOIL HEALTH",
    ministry: "Department of Agriculture & Farmers Welfare",
    summary:
      "Soil testing insights to help farmers plan balanced fertiliser use.",
    benefit:
      "A soil report with nutrient analysis and recommendations for improving soil health and crop productivity.",
    eligibility:
      "Farmers can use the Soil Health Card portal to request a card or find a nearby soil testing laboratory.",
    steps: [
      "Use the portal to locate a soil testing laboratory near your farm.",
      "Submit a representative soil sample through the local process.",
      "Use the report recommendations when planning fertiliser and crop inputs.",
    ],
    image: require("../assets/images/schemes/soil-health.png"),
    sourceUrl: "https://soilhealth.dac.gov.in/",
    sourceLabel: "Open Soil Health portal",
  },
  {
    id: "kisan-credit-card",
    name: "Kisan Credit Card",
    shortName: "KCC",
    ministry: "Ministry of Finance / Agriculture & Farmers Welfare",
    summary:
      "Convenient short-term credit for cultivation and allied farm activities.",
    benefit:
      "A revolving credit facility that can help cover crop production costs and eligible allied activities, subject to bank terms.",
    eligibility:
      "Farmers, tenant farmers, sharecroppers, and eligible self-help or joint liability groups may apply through participating banks.",
    steps: [
      "Ask a participating bank for the current KCC application and terms.",
      "Keep identity, address, land or cultivation, and bank documents ready.",
      "Review the sanctioned limit, interest, repayment, and insurance conditions before accepting.",
    ],
    image: require("../assets/images/schemes/kcc.png"),
    sourceUrl: "https://pmkisan.gov.in/Documents/Kcc.pdf",
    sourceLabel: "View official KCC form",
  },
];

export function getScheme(id: string) {
  return schemes.find((scheme) => scheme.id === id);
}
