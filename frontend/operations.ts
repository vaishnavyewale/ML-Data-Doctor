export const actionNames: Record<string, string> = {
  mean: "Mean fill",
  median: "Median fill",
  mode: "Most frequent value",
  indicator: "Missing indicator",
  constant: "Constant fill",
  minmax: "Min-max scaling",
  robust: "Robust scaling",
  log: "Log of one plus value",
  power: "Yeo-Johnson power transform",
  frequency: "Frequency encoding",
  rare: "Group rare labels",
  ordinal: "Ordinal encoding",
  normalize: "Trim and standardize case",
  numeric: "Convert to number",
  clip: "Clip to IQR fences",
  scale: "Standard scaling",
  onehot: "One-hot encoding",
  drop: "Remove column from output",
  deduplicate: "Remove duplicate rows",
};
export const actions: Record<string, string> = {
  mean: "Training average. Sensitive to extreme values.",
  minmax:
    "Map the training range to zero through one. New observations can exceed this range.",
  robust: "Center on the training median and scale by IQR.",
  log: "Log of one plus a nonnegative value. Changes feature units.",
  power: "Fit a Yeo-Johnson transformation. Review distribution changes.",
  frequency:
    "Replace categories with observed shares. Unseen labels map to zero.",
  rare: "Group labels below 1% into __OTHER__. May hide subgroups.",
  constant: "Fill missing entries with a chosen value.",
  ordinal: "Specify all levels separated by |. Unknown levels map to −1.",
  median: "Fill gaps with the training median. This may narrow the spread.",
  mode: "Fill with the most frequent training value. This can amplify the majority.",
  indicator:
    "Add a binary flag before filling missing values. It can capture collection bias.",
  normalize: "Trim whitespace and fold case. Distinct labels may merge.",
  numeric:
    "Convert numeric text to floating point. Leading zeros and precision can be lost.",
  clip: "Cap extremes at training IQR fences. Genuine extremes may matter.",
  scale:
    "Standardize using training mean and spread. Helpful for distance models, less interpretable.",
  onehot:
    "Expand up to 32 complete training labels. Unseen or missing test labels become all zeros.",
  drop: "Exclude the column. Check its predictive value first.",
  deduplicate:
    "Remove exact training duplicates first. Repeated observations may be valid.",
};
export const demo =
  "age,city,visits,renewed\n22,Pune,3,yes\n35,Mumbai,7,no\n,Pune,4,yes\n28,pune,2,no\n28,pune,2,no\n42,Delhi,64,yes\n33,Delhi,5,yes\n31,Mumbai,2,no\n38,Pune,5,no\n25,Delhi,3,yes";
export const groups: Record<string, string[]> = {
  "Missing values": ["mean", "median", "mode", "constant", "indicator"],
  "Categorical encoding": ["onehot", "frequency", "ordinal", "rare"],
  Scaling: ["scale", "robust", "minmax"],
  "Numerical transformations": ["log", "power"],
  "Outlier handling": ["clip"],
  "Column management": ["numeric", "normalize", "drop"],
  "Duplicate handling": ["deduplicate"],
};
