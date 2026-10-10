# Model A — algorithm comparison

Protocol: 5-fold stratified CV x 2 repeats, identical folds for all models; TF-IDF(1-2 grams, min_df=2, 20k features) fitted inside each fold. Rows: {'chronic_synth': 2700, 'real': 2000, 'template': 500}.
Primary metric: macro-F1 on **real** test rows (generated rows inflate scores).

| Rank | Model | Real macro-F1 (mean ± sd) | Real accuracy | All-rows macro-F1 | Δ vs LR | p (paired t) | s/fold |
|---:|---|---:|---:|---:|---:|---:|---:|
| 1 | Linear SVM | 0.7933 ± 0.0215 | 0.7935 | 0.9237 | +0.0162 | 0.0148 | 0.6 |
| 2 | Soft-voting ensemble (LR + SVM + RF) | 0.7835 ± 0.0225 | 0.7842 | 0.9202 | +0.0064 | 0.255 | 7.7 |
| 3 | Logistic regression (current) | 0.7771 ± 0.0275 | 0.7775 | 0.9173 | +0.0000 | — | 2.4 |
| 4 | Complement Naive Bayes | 0.7646 ± 0.0221 | 0.7472 | 0.9023 | -0.0125 | 0.0662 | 0.2 |
| 5 | Random forest (300 trees) | 0.7226 ± 0.0201 | 0.7230 | 0.8971 | -0.0545 | 8.35e-06 | 5.0 |

**Verdict:** Keep logistic regression: the best alternative (Linear SVM) is only +0.0162 macro-F1 better, within the 0.02 margin, and LR keeps the coefficient-based explanations.
