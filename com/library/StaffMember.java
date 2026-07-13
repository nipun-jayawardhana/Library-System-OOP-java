package com.library;

/**
 * Concrete class representing a Staff Member.
 * Implements a maximum borrow limit of 10 items.
 */
public class StaffMember extends Member {

    public StaffMember(String memberId, String name) {
        super(memberId, name);
    }

    @Override
    public int getMaxBorrowLimit() {
        return 10;
    }

    @Override
    public String getMemberType() {
        return "Staff";
    }
}
