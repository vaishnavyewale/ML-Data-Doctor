from pathlib import Path

import pandas as pd


class DatasetIngestionError(Exception):
    """Raised when a dataset cannot be loaded."""


def load_dataset(file_path: str | Path, *, preserve_text: bool = False) -> pd.DataFrame:
    """
    Load a CSV or Excel dataset into a Pandas DataFrame.

    Args:
        file_path: Path to the dataset.
        preserve_text: Preserve literal NA labels and leading zeros during upload.

    Returns:
        A Pandas DataFrame containing the loaded dataset.

    Raises:
        DatasetIngestionError: If the file is missing, unsupported,
        or cannot be loaded.
    """

    if not isinstance(file_path, (str, Path)):
        raise TypeError("file_path must be a string or pathlib.Path object.")

    path = Path(file_path)

    if not path.exists():
        raise DatasetIngestionError(f"Dataset file not found: {path}")

    if not path.is_file():
        raise DatasetIngestionError(f"The provided path is not a file: {path}")

    file_extension = path.suffix.lower()

    options = (
        {"keep_default_na": False, "na_values": [""], "dtype": "string"}
        if preserve_text
        else {}
    )
    try:
        if file_extension == ".csv":
            dataframe = pd.read_csv(path, skip_blank_lines=not preserve_text, **options)

        elif file_extension == ".xlsx":
            dataframe = pd.read_excel(path, engine="openpyxl", **options)

        else:
            raise DatasetIngestionError(
                f"Unsupported file format '{file_extension}'. "
                "Supported formats: .csv, .xlsx"
            )

    except DatasetIngestionError:
        raise

    except (pd.errors.ParserError, pd.errors.EmptyDataError, ValueError) as error:
        raise DatasetIngestionError(
            f"Could not parse dataset '{path}': {error}"
        ) from error

    except OSError as error:
        raise DatasetIngestionError(
            f"Could not read dataset '{path}': {error}"
        ) from error

    return dataframe
