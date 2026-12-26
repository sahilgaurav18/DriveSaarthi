"""Authoritative backend financial calculation engine using exact Decimal arithmetic."""

from __future__ import annotations

from dataclasses import dataclass
from decimal import ROUND_HALF_UP, Decimal

ZERO = Decimal("0.00")
TWO_PLACES = Decimal("0.01")
HUNDRED = Decimal("100")


def _q(val: Decimal | int | str | None) -> Decimal:
    if val is None:
        return ZERO
    return Decimal(str(val)).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)


@dataclass(frozen=True, slots=True)
class FeeBreakdown:
    base_fee: Decimal
    discount_amount: Decimal
    taxable_amount: Decimal
    gst_rate: Decimal
    is_interstate: bool
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    total_tax: Decimal
    govt_fee: Decimal
    total_payable: Decimal
    paid_amount: Decimal
    outstanding_amount: Decimal


def calculate_fee_breakdown(
    *,
    base_fee: Decimal | int | str,
    discount_amount: Decimal | int | str = ZERO,
    gst_rate: Decimal | int | str = Decimal("18.00"),
    govt_fee: Decimal | int | str = ZERO,
    is_interstate: bool = False,
    paid_amount: Decimal | int | str = ZERO,
) -> FeeBreakdown:
    """Compute GST (CGST+SGST intra-state or IGST inter-state) + govt fee using ROUND_HALF_UP."""
    base = max(ZERO, _q(base_fee))
    disc = min(base, max(ZERO, _q(discount_amount)))
    rate = max(ZERO, _q(gst_rate))
    govt = max(ZERO, _q(govt_fee))
    paid = max(ZERO, _q(paid_amount))

    taxable = max(ZERO, (base - disc).quantize(TWO_PLACES, rounding=ROUND_HALF_UP))
    total_tax = (taxable * rate / HUNDRED).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)

    if is_interstate:
        cgst = ZERO
        sgst = ZERO
        igst = total_tax
    else:
        cgst = (total_tax / Decimal("2")).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        # Assign rounding remainder to SGST so cgst + sgst == total_tax exactly.
        sgst = (total_tax - cgst).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
        igst = ZERO

    total_payable = (taxable + total_tax + govt).quantize(TWO_PLACES, rounding=ROUND_HALF_UP)
    outstanding = max(ZERO, (total_payable - paid).quantize(TWO_PLACES, rounding=ROUND_HALF_UP))

    return FeeBreakdown(
        base_fee=base,
        discount_amount=disc,
        taxable_amount=taxable,
        gst_rate=rate,
        is_interstate=is_interstate,
        cgst_amount=cgst,
        sgst_amount=sgst,
        igst_amount=igst,
        total_tax=total_tax,
        govt_fee=govt,
        total_payable=total_payable,
        paid_amount=paid,
        outstanding_amount=outstanding,
    )

