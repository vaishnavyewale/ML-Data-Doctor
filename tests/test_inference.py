import pandas as pd
import pytest

from ml_data_doctor.profiler.upload import infer


@pytest.mark.parametrize("value", ["0012", "12345678901234567890", "-004"])
def test_holdout_cannot_silently_lose_identifier_precision(value):
    train = pd.DataFrame({"code": ["10", "12"]})
    holdout = pd.DataFrame({"code": [value]})
    with pytest.raises(ValueError, match="text"):
        infer(train, holdout)
    a, b = infer(train, holdout, ("code",))
    assert a.equals(train) and b.equals(holdout)


@pytest.mark.parametrize(
    "value",
    [" 0012 ", "1234567890123456.7", "0.1234567890123456", "1234567890123456e-3"],
)
def test_numeric_text_is_preserved(value):
    raw = pd.DataFrame({"x": [value, "1"]})
    assert infer(raw, None)[0].equals(raw)
    with pytest.raises(ValueError, match="text"):
        infer(pd.DataFrame({"x": ["1", "2"]}), raw)
