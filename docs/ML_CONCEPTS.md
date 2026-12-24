# Statistical and ML decisions

Preparing a version fits preprocessing parameters. Experiments fit classifiers or regressors separately on training folds. Detection can use optional anomaly estimators. A rule can be useful without being a prediction. The optional language model produces explanations and never chooses which transformation to execute.

## Profile and quality

For n rows and d columns, let m be missing cells and r the number of duplicate rows beyond their first occurrence.

$$Q=100(1-m/(nd))(1-r/n).$$

For 10 × 4 cells with one missing and one repeated row, Q = 100 × 39/40 × 9/10 = 87.75. Empty datasets are rejected. The product penalizes both incompleteness and repetition. It ignores correctness, fairness, leakage, class frequencies and predictive performance. Dropping a useful sparse feature can raise Q while damaging the model. Compare row and column counts alongside Q.

A column's missing percentage is 100 × missing / n. Unique counts exclude gaps. A constant has one observed value. An all-empty column has zero. A constant may be a useful collection warning. Dropping it may lose future information. Memory is the deep Pandas estimate including the index, not process memory or file size.

Mean is Σx/n. Sample standard deviation is √(Σ(x−mean)²/(n−1)). For [1,2,3], mean = 2 and sample deviation = 1. A single observation has no sample deviation. The profile omits undefined stats. Quartiles are the 25th, 50th and 75th percentiles. Pandas interpolates between adjacent ranks when needed. Histograms group values into up to ten equal-width bins, right boundary included in the final bin. Binning hides details. For text the chart shows up to ten most frequent labels without collapsing others into an invented count.

## Missingness and type decisions

- Missing completely at random means gaps do not depend on measured or unmeasured values. Missing at random allows dependence on observed covariates. Missing not at random allows dependence on the unobserved value. Counts alone cannot distinguish them. A skipped salary question may be informative.
- Median is the middle sorted value or average of the two middle values. [1,3,100] gives 3 versus a mean of 34.67. It resists skew. Repeating the median reduces variability and can weaken relationships. With [1,3,missing] the fitted value is 2.
- Mode is the most frequent value. [A,B,A,missing] becomes [A,B,A,A]. A tie uses the first Pandas mode. This is simple but can exaggerate the majority. There is no median or mode for an entirely empty feature.
- A missing indicator I equals 1 for absent values and 0 otherwise. Add it before imputation. [2,missing] gives [0,1]. Indicators may capture a collection process that changes in production.
- A text feature is flagged as numeric-looking when at least 80% of observed entries parse. [1,2,3,4,"?"] meets the threshold but conversion is blocked until the invalid entry is resolved. Leading zeros can be significant in postal codes. Floating-point conversion may round large integers.
- Normalize trims outer whitespace and case-folds Unicode. " Pune " and "pune" become one label. The count reports distinct labels merged. Review case-sensitive identifiers first.

## Duplicate records and extremes

Exact duplicate rows include all original fields, including the outcome. Deduplication keeps the first training occurrence. Two identical purchases can be separate events. Removing one changes the empirical weight. Feature overlap warnings ignore the target. Use a group-aware split if the same person occurs repeatedly. Confirmed exact duplicates can be removed before creating the split. A later training recipe cannot undo earlier contamination.

The interquartile range IQR = Q3 − Q1. Flag x below Q1 − 1.5 IQR or above Q3 + 1.5 IQR. For [1,2,3,4,500], Q1=2, Q3=4, IQR=2 and bounds are [−1,7]. Optional clipping maps x to min(upper,max(lower,x)), so 500 becomes 7. This limits influence without deleting the record. It distorts tails. A zero IQR can flag every deviation. Small samples and skewed distributions deserve manual review.

## Encoding and scaling

A text feature is high-cardinality under this rule when k ≥ 20 and k / observed count > 0.5. For 60 unique IDs in 100 observations the ratio is 0.6. Wide indicator matrices consume memory and can memorize individuals. High uniqueness alone does not establish irrelevance.

One-hot encoding maps K labels to K binary features. Training labels A and B give A → [1,0], B → [0,1]. Unknown C or missing inference labels give [0,0]. Complete training labels are required and K ≤ 32. The fitted encoder stores category order. One-hot avoids invented order but increases dimensionality and can cause exact collinearity with an intercept. Index suffixes refer to the fitted vocabulary.

Standardization uses z = (x−μ)/σ with training population σ = √(Σ(x−μ)²/n). For [2,4], μ=3, σ=1, so 2 maps to −1, 4 to 1 and a held-out 8 to 5. StandardScaler uses a scale factor of one for constant features and preserves missing values. Scaling helps distance-based models and regularized linear models. Tree thresholds are usually less sensitive. Outliers affect mean and variance. Scaling does not guarantee a Gaussian distribution.

## Objective and leakage

Classification predicts a class. Regression predicts a numeric quantity. Majority share is max class count / labeled count. More than 80% triggers a warning, and one class gets a separate warning. With 95 negatives and 5 positives, always predicting negative gives 95% accuracy and zero positive recall. Recall = TP/(TP+FN), precision = TP/(TP+FP), F1 = 2PR/(P+R) when defined. Macro F1 averages class F1 equally. Model comparisons report macro precision, recall and F1 over the training classes. Undefined class precision or recall contributes zero. Balanced accuracy averages recall over classes observed in the evaluation partition. Binary ranking metrics require both classes.

A target copy can make validation misleading. An exact match is checked, but a future field such as payout date could leak the outcome without matching it. Audit availability at prediction time. Missing labels require review, not feature-style imputation.

For a random split, the test size is rounded up from n × fraction. A fixed seed stabilizes random partitions for the same data, ordering and environment. Stratification approximately preserves class proportions when possible. It may fail on sparse classes. Time series require chronological separation. Related records require grouped splitting.

The engine fits only training parameters and calls transform on the holdout. Structural parsing checks the uploaded file. Numeric inference uses training examples. Only the chosen pipeline is refitted on all training rows for explicit final scoring. For rigorous external evaluation define a schema upstream and keep a final independent test set. Repeatedly tuning based on holdout observations undermines independence. During cross-validation refit a fresh pipeline inside each training fold. Never reuse a full-training fitted scaler across folds.

### Reading model comparisons

MAE is mean absolute error in target units. RMSE gives larger misses more weight. Both favor smaller values. R² compares squared errors with predicting the evaluation mean. Negative values are possible and constant outcomes make it undefined. The separate dummy regressor predicts the training mean. The dummy classifier predicts the most common training label.

Compare means on identical training folds, then inspect individual folds and spread. The recommendation rule compares the paired gap with variation across folds. It cannot establish statistical significance or guarantee new-data performance. Reserve an independent test and avoid adapting the plan to repeated test results. A previously processed upload may already encode future or test information.
