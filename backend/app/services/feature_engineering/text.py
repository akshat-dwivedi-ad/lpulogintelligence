from dataclasses import dataclass

import numpy as np
from scipy import sparse
from sklearn.decomposition import TruncatedSVD
from sklearn.feature_extraction.text import TfidfVectorizer


DEFAULT_VECTORIZER_CONFIG = {
    "ngram_range": [1, 2],
    "min_df": 1,
    "max_df": 1.0,
    "sublinear_tf": True,
    "max_features": 20000,
    "stop_words": [
        "a",
        "an",
        "and",
        "are",
        "as",
        "at",
        "be",
        "by",
        "for",
        "from",
        "in",
        "into",
        "is",
        "it",
        "of",
        "on",
        "or",
        "the",
        "to",
        "with",
    ],
    "token_pattern": r"(?u)\b[\w][\w./:@+-]*\b",
}


@dataclass
class TextFeatures:
    matrix: sparse.csr_matrix
    vectorizer: TfidfVectorizer | None
    configuration: dict
    vocabulary: list[str]


def build_tfidf(messages: list[str], config: dict | None = None) -> TextFeatures:
    supplied = config or {}
    defaults = {
        **DEFAULT_VECTORIZER_CONFIG,
        "min_df": 2 if len(messages) >= 20 else 1,
        "max_df": 0.95 if len(messages) >= 20 else 1.0,
    }
    options = {**defaults, **supplied}
    options["ngram_range"] = tuple(options["ngram_range"])
    clean_messages = [str(message or "").strip() for message in messages]
    if not clean_messages:
        raise ValueError("At least one log message is required for vectorization.")
    if not any(clean_messages):
        return TextFeatures(
            sparse.csr_matrix((len(clean_messages), 1), dtype=np.float64),
            None,
            {**options, "empty_vocabulary": True},
            [],
        )
    vectorizer = TfidfVectorizer(**options)
    try:
        matrix = vectorizer.fit_transform(clean_messages).tocsr()
    except ValueError as exc:
        message = str(exc).lower()
        if "empty vocabulary" not in message and "no terms remain" not in message:
            raise
        if "min_df" not in supplied or "max_df" not in supplied:
            fallback_options = {**options, "min_df": 1, "max_df": 1.0}
            fallback = TfidfVectorizer(**fallback_options)
            try:
                matrix = fallback.fit_transform(clean_messages).tocsr()
                return TextFeatures(
                    matrix,
                    fallback,
                    {**fallback_options, "small_corpus_fallback": True},
                    fallback.get_feature_names_out().tolist(),
                )
            except ValueError as fallback_exc:
                fallback_message = str(fallback_exc).lower()
                if "empty vocabulary" not in fallback_message and "no terms remain" not in fallback_message:
                    raise
        return TextFeatures(
            sparse.csr_matrix((len(clean_messages), 1), dtype=np.float64),
            None,
            {**options, "empty_vocabulary": True},
            [],
        )
    return TextFeatures(
        matrix,
        vectorizer,
        options,
        vectorizer.get_feature_names_out().tolist(),
    )


def reduce_sparse_text(matrix: sparse.csr_matrix, max_components: int = 32) -> np.ndarray:
    row_count, column_count = matrix.shape
    if row_count == 0:
        return np.empty((0, 0), dtype=float)
    if row_count > 1:
        if matrix.nnz == 0:
            return np.zeros((row_count, 1), dtype=float)
        first_start, first_end = matrix.indptr[0], matrix.indptr[1]
        first_indices = matrix.indices[first_start:first_end]
        first_data = matrix.data[first_start:first_end]
        identical_rows = all(
            matrix.indptr[index + 1] - matrix.indptr[index] == first_end - first_start
            and np.array_equal(
                matrix.indices[matrix.indptr[index] : matrix.indptr[index + 1]],
                first_indices,
            )
            and np.array_equal(
                matrix.data[matrix.indptr[index] : matrix.indptr[index + 1]], first_data
            )
            for index in range(1, row_count)
        )
        if identical_rows:
            return np.zeros((row_count, 1), dtype=float)
    if column_count <= 1 or row_count <= 1:
        return matrix.toarray()
    components = min(max_components, row_count - 1, column_count - 1)
    if components < 1:
        return matrix.toarray()
    reduced = TruncatedSVD(n_components=components, random_state=42).fit_transform(matrix)
    return np.asarray(reduced, dtype=float)
