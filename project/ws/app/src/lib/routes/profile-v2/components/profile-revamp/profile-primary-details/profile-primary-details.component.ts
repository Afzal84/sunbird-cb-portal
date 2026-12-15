import { Component, EventEmitter, Input, OnInit, Output } from '@angular/core'
import { MatSnackBar } from '@angular/material/snack-bar'
import { ProfileV2RevampService } from '../../../services/profile-v2-revamp.service'
import { HttpErrorResponse } from '@angular/common/http'
import { ConfigurationsService, EventService, WsEvents } from '@sunbird-cb/utils-v2'
import * as _ from 'lodash'
import { MatDialog } from '@angular/material/dialog'
import { WithdrawRequestComponent } from '../../withdraw-request/withdraw-request.component'
import { RejectionReasonPopupComponent } from '../../rejection-reason-popup/rejection-reason-popup.component'
import { ActivatedRoute, Router } from '@angular/router'
import { ConfigDetails } from '@sunbird-cb/consumption'

@Component({
  selector: 'ws-app-profile-primary-details',
  templateUrl: './profile-primary-details.component.html',
  styleUrls: ['./profile-primary-details.component.scss'],
  standalone: false
})
export class ProfilePrimaryDetailsComponent implements OnInit {
  @Input() primaryDetails: any
  @Input() isCurrentUser = false
  @Input() enableWTR = false
  @Input() enableWR = false
  @Input() unVerifiedObj = {
    designation: '',
    group: '',
    organization: '',
    groupRequestTime: 0,
    designationRequestTime: 0,
  }
  @Input() rejectedFields = {
    name: '',
    group: '',
    designation: '',
    groupRejectionComments: '',
    designationRejectionComments: '',
    groupRejectionTime: 0,
    designationRejectionTime: 0,
  }
  @Input() approvalPendingFields: any = []
  @Input() primaryDetailsOtherDetailsConfig: any
  @Input() apiConfig: any

  @Output() openProfileEditDialog = new EventEmitter()
  @Output() getApprovalStatus = new EventEmitter()
  @Output() updateWithdrawalStatus = new EventEmitter()
  @Output() designationApprovedTimeChange = new EventEmitter()

  groupApprovedTime = 0
  designationApprovedTime = 0
  panelOpenState = false
  isIgotOrg = false
  isNotMyUser = false

  constructor(
    private profileV2RevampSvc: ProfileV2RevampService,
    private matSnackBar: MatSnackBar,
    private configService: ConfigurationsService,
    private dialog: MatDialog,
    private route: ActivatedRoute,
    private router: Router,
    private events: EventService,
  ) { }

  ngOnInit(): void {
    this.getApprovedFields()
    this.isNotMyUser = _.get(this.configService, 'unMappedUser.profileDetails.profileStatus', '').toLowerCase() === 'not-my-user' ? true : false
    this.isIgotOrg = _.get(this.configService, 'unMappedUser.profileDetails.employmentDetails.departmentName', '').toLowerCase() === 'igot' ? true : false
    this.route.fragment.subscribe(fragment => {
      if (fragment === 'primaryDetails' && this.showPrimaryDetailsEdit) {
        setTimeout(() => {
          this.editPrimaryDetails('Primary Details')
        }, 500)
      }
    })
  }

  getApprovedFields(): void {
    const requesrtBody = {
      serviceName: 'profile',
      applicationStatus: 'APPROVED',
    }
    const configDetails: ConfigDetails = this.getConfigDetails('userWFApplicationFieldsSearch')
    this.profileV2RevampSvc.fetchApprovalDetails(configDetails, requesrtBody)
      .subscribe((_res: any) => {
        if (_res && _res.result && _res.result.data && Array.isArray(_res.result.data)) {
          _res.result.data.filter((obj: any) => {
            this.groupApprovedTime = (obj.hasOwnProperty('group') && obj.lastUpdatedOn > this.groupApprovedTime) ?
              obj.lastUpdatedOn : this.groupApprovedTime

            this.designationApprovedTime = (obj.hasOwnProperty('designation') && obj.lastUpdatedOn > this.designationApprovedTime) ?
              obj.lastUpdatedOn : this.designationApprovedTime
          })
        }
        this.designationApprovedTimeChange.emit(this.designationApprovedTime)
      }, (error: HttpErrorResponse) => {
        if (!error.ok) {
          this.openSnackbar(this.handleTranslateTo('somethingWentWrongPleaseTryAgain'))
        }
      })
  }

  editPrimaryDetails(header: string) {
    this.openProfileEditDialog.emit(header)
    // Logic to edit primary details
  }

  get isUserVolunteer(): boolean {
    const designation = (_.get(this.primaryDetails, 'designation') || '').toString().toLowerCase()
    return designation === 'volunteer'
      || (this.isCurrentUser && !!this.configService.userRoles && this.configService.userRoles.has('volunteer'))
  }

  // volunteers get their designation assigned by the system, so it is always
  // treated as verified — no "Not verified" chip for them
  get isDesignationVerified(): boolean {
    if (this.isUserVolunteer) {
      return true
    }
    return _.get(this.primaryDetails, 'profileDesignationStatus') === 'VERIFIED'
  }

  // Other Details field visibility is fully config-driven
  // (profile-v2.json -> profileConfig.basicDetails.otherDetails.fields.<key>.enabled):
  //  - no fields map in config -> show everything
  //  - fields map present -> only the keys explicitly enabled there are shown
  showOtherDetailsField(fieldKey: string): boolean {
    const fields = _.get(this.primaryDetailsOtherDetailsConfig, 'otherDetails.fields')
    if (!fields || !Object.keys(fields).length) {
      return true
    }
    return _.get(fields, `${fieldKey}.enabled`) === true
  }

  // the edit/withdraw block renders only when the field flag allows it, the
  // section is not marked read-only (editable: false), and the user is not a
  // volunteer — volunteers cannot edit their system-assigned primary details
  get showEditTransferRequestSection(): boolean {
    if (_.get(this.primaryDetailsOtherDetailsConfig, 'primaryDetails.editable') === false) {
      return false
    }
    if (this.isUserVolunteer) {
      return false
    }
    return !!_.get(this.primaryDetailsOtherDetailsConfig, 'primaryDetails.fields.editTransferRequest.enabled')
  }

  // the section-header info tooltip renders only when the config explicitly
  // enables it; a missing config entry keeps it hidden
  get showPrimaryDetailsTooltip(): boolean {
    return _.get(this.primaryDetailsOtherDetailsConfig, 'primaryDetails.fields.tooltip.enabled', false) === true
  }

  get showPrimaryDetailsEdit(): boolean {
    const canEdit = false
    if (!this.enableWTR && !this.enableWR && this.isCurrentUser && !(this.isNotMyUser || this.isIgotOrg)) {
      return true
    }
    return canEdit
  }

  get disablePrimaryDetailsEdit(): boolean {
    const disable = false
    if (this.enableWTR && !(this.isNotMyUser && this.isIgotOrg)) {
      return true
    }
    return disable
  }

  get showWithdrawRequestBtn(): boolean {
    if (this.enableWR && this.isCurrentUser && !(this.isNotMyUser && this.isIgotOrg)) {
      return true
    }
    return false
  }

  get showApprovalStatus(): boolean {
    if (
      (this.groupApprovedTime < this.rejectedFields.groupRejectionTime ||
        this.groupApprovedTime < this.unVerifiedObj.groupRequestTime ||
        this.designationApprovedTime < this.rejectedFields.designationRejectionTime ||
        this.designationApprovedTime < this.unVerifiedObj.designationRequestTime) &&
      this.isCurrentUser &&
      _.get(this.primaryDetailsOtherDetailsConfig, 'primaryDetails.fields.approvalStatus.enabled', true)
    ) {
      return true
    }
    return false
  }

  get showGroupPending(): boolean {
    return (
      !!this.unVerifiedObj.group &&
      this.groupApprovedTime < this.unVerifiedObj.groupRequestTime &&
      this.rejectedFields.groupRejectionTime < this.unVerifiedObj.groupRequestTime
    )
  }

  get showGroupRejection(): boolean {
    return (
      !!this.rejectedFields.group &&
      this.groupApprovedTime < this.rejectedFields.groupRejectionTime &&
      this.unVerifiedObj.groupRequestTime < this.rejectedFields.groupRejectionTime &&
      this.unVerifiedObj.designationRequestTime < this.rejectedFields.groupRejectionTime
    )
  }

  get showDesignationPending(): boolean {
    return (
      !!this.unVerifiedObj.designation &&
      this.designationApprovedTime < this.unVerifiedObj.designationRequestTime &&
      this.rejectedFields.designationRejectionTime < this.unVerifiedObj.designationRequestTime
    )
  }

  get showDesignationRejection(): boolean {
    return (
      !!this.rejectedFields.designation &&
      this.designationApprovedTime < this.rejectedFields.designationRejectionTime &&
      this.unVerifiedObj.designationRequestTime < this.rejectedFields.designationRejectionTime &&
      this.unVerifiedObj.groupRequestTime < this.rejectedFields.designationRejectionTime
    )
  }

  viewReason(comments: string) {
    this.dialog.open(RejectionReasonPopupComponent, {
      data: {
        comments,
        buttonText: 'OK',
      },
      disableClose: true,
      width: '500px',
      maxWidth: '90vw',
    })
  }

  showWithdrawRequestPopup() {
    const dialogRef = this.dialog.open(WithdrawRequestComponent, {
      data: {
        withDrawType: 'primaryDetails',
      },
      disableClose: true,
      panelClass: 'common-modal',
    })

    dialogRef.afterClosed().subscribe((value: boolean) => {
      if (value) {
        this.handleWithdrawRequest()
      }
    })
  }

  handleWithdrawRequest(): void {
    this.approvalPendingFields.forEach((_obj: any) => {
      const userId = _.get(this.configService.unMappedUser, 'id')
      const payload = {
        action: 'WITHDRAW',
        state: 'SEND_FOR_APPROVAL',
        userId,
        applicationId: userId,
        actorUserId: userId,
        wfId: _obj.wfId,
        serviceName: 'profile',
        updateFieldValues: [],
        comment: '',
      }
      const configDetails: ConfigDetails = this.getConfigDetails('workflowHandlerTransition')
      this.profileV2RevampSvc.withDrawRequest(configDetails, payload)
        .subscribe((_res: any) => {
          this.getApprovalStatus.emit('withdraw')
          this.unVerifiedObj.group = ''
          this.unVerifiedObj.designation = ''
          this.openSnackbar(this.handleTranslateTo('withdrawRequestSuccess'))
          this.enableWR = false
          this.updateWithdrawalStatus.emit(false)
        }, (error: HttpErrorResponse) => {
          if (!error.ok) {
            this.openSnackbar(this.handleTranslateTo('unableWithdrawRequest'))
          }
        })
    })
  }

  handleRedirectToCompetencyPassbook(): void {
    this.raiseTelemetry('Competency Passbook')
    this.router.navigate(['/page/competency-passbook/list'])
  }

  raiseTelemetry(tabname: string): void {
    const name = tabname.toLowerCase().split(' ').join('-')
    this.events.raiseInteractTelemetry(
      {
        type: WsEvents.EnumInteractTypes.CLICK,
        id: `${name}`,
      },
      {},
      {
        module: WsEvents.EnumTelemetrymodules.PROFILE,
      }
    )
  }



  handleTranslateTo(menuName: string): string {
    return this.profileV2RevampSvc.handleTranslateTo(menuName)
  }

  private openSnackbar(primaryMsg: string, duration: number = 5000) {
    this.matSnackBar.open(primaryMsg, 'X', {
      duration,
    })
  }

  getConfigDetails(configKey: string): ConfigDetails {
    return {
      apiConfig: this.apiConfig,
      urlConfigPath: configKey,
      defaultUrl: '',
    }
  }
}
